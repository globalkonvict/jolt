// Onboarding.tsx: the first screen when no supported runtime is found.
//
// Why it exists: BUILD_BRIEF section 5.2: three choices: install Node.js LTS
// for this app only, open instructions to install Node.js, Bun or Deno, or
// scan again. Set as a report's title page with a numbered procedure (M3 shape
// brief). The install needs an explicit click, shows progress, can be
// cancelled, and says what it does before it starts: where it downloads from,
// that the checksum is verified, and that nothing outside the app changes.
// Talks to: the controller (`init` rescans), `ipc.installNode`, `ipc.openLink`.

import type { Progress } from '@jolt/protocol/ipc';
import { useRef, useState } from 'react';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { PRODUCT_NAME, strings } from '../strings';
import { INSTALL_PAGES } from './links';
import styles from './Onboarding.module.css';

type Install =
  | { state: 'idle' }
  | { state: 'running'; progress: Progress | null }
  | { state: 'cancelled' }
  | { state: 'failed'; message: string };

const STEPS = ['checking', 'downloading', 'verifying', 'unpacking'] as const;

/** The onboarding screen. */
export function Onboarding() {
  const controller = useController();
  const runtimes = useStore(controller.app, (s) => s.runtimes);
  const [install, setInstall] = useState<Install>({ state: 'idle' });
  const [scanned, setScanned] = useState(false);
  // Set by Cancel, so the failure that follows reads as a cancel, whatever its words.
  const cancelled = useRef(false);
  const scanning = runtimes === null;
  const tooOld = (runtimes ?? []).filter((r) => r.support.status === 'tooOld');

  const start = async () => {
    cancelled.current = false;
    setInstall({ state: 'running', progress: null });
    try {
      await controller.ipc.installNode((progress) => setInstall({ state: 'running', progress }));
      setInstall({ state: 'idle' });
      // Detection finds the new Node.js and the window moves on to the code.
      await controller.init();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setInstall(cancelled.current ? { state: 'cancelled' } : { state: 'failed', message });
    }
  };
  const scan = async () => {
    await controller.init();
    setScanned(true);
  };

  return (
    <div className={styles.screen}>
      <header className={styles.strip}>
        <span className={styles.product}>{PRODUCT_NAME}</span>
      </header>
      <main className={styles.page} aria-labelledby="onboarding-title">
        <h1 id="onboarding-title" className={styles.title}>
          {strings.onboarding.title}
        </h1>
        <p className={styles.lead}>{strings.onboarding.lead(PRODUCT_NAME)}</p>
        {tooOld.length > 0 && (
          <ul className={styles.tooOld}>
            {tooOld.map((r) => (
              <li key={r.path}>
                {strings.onboarding.tooOld(
                  `${r.name} ${r.version.major}.${r.version.minor}.${r.version.patch}`,
                  r.path,
                  r.support.status === 'tooOld'
                    ? `${r.support.minimum.major}.${r.support.minimum.minor}`
                    : '',
                )}
              </li>
            ))}
          </ul>
        )}
        <ol className={styles.steps}>
          <li className={styles.step}>
            <h2 className={styles.stepTitle}>{strings.onboarding.installTitle(PRODUCT_NAME)}</h2>
            <p className={styles.text}>{strings.onboarding.installText(PRODUCT_NAME)}</p>
            {install.state === 'running' ? (
              <InstallProgress
                progress={install.progress}
                onCancel={() => {
                  cancelled.current = true;
                  void controller.ipc.cancelInstall();
                }}
              />
            ) : (
              <button type="button" className={styles.primary} onClick={() => void start()}>
                {install.state === 'failed'
                  ? strings.onboarding.tryAgain
                  : strings.onboarding.install}
              </button>
            )}
            {install.state === 'cancelled' && (
              <p className={styles.note} role="status">
                {strings.onboarding.cancelled}
              </p>
            )}
            {install.state === 'failed' && (
              <p className={styles.failed} role="alert">
                {install.message}
              </p>
            )}
          </li>
          <li className={styles.step}>
            <h2 className={styles.stepTitle}>{strings.onboarding.yourselfTitle}</h2>
            <p className={styles.text}>{strings.onboarding.yourselfText}</p>
            <div className={styles.links}>
              {INSTALL_PAGES.map((page) => (
                <button
                  key={page.url}
                  type="button"
                  className={styles.link}
                  onClick={() => void controller.ipc.openLink(page.url)}
                >
                  {strings.onboarding.openPage(page.name)}
                </button>
              ))}
            </div>
          </li>
          <li className={styles.step}>
            <h2 className={styles.stepTitle}>{strings.onboarding.scanTitle}</h2>
            <p className={styles.text}>{strings.onboarding.scanText}</p>
            <button
              type="button"
              className={styles.button}
              disabled={scanning}
              onClick={() => void scan()}
            >
              {scanning ? strings.strip.scanning : strings.onboarding.scan}
            </button>
            {scanned && !scanning && (
              <p className={styles.note} role="status">
                {strings.onboarding.stillNone}
              </p>
            )}
          </li>
        </ol>
      </main>
    </div>
  );
}

/** The install's steps, ticked off in order, with the download counted in megabytes. */
function InstallProgress({ progress, onCancel }: { progress: Progress | null; onCancel(): void }) {
  const current = progress === null ? -1 : STEPS.indexOf(progress.phase);
  const mb = (bytes: number) => (bytes / 1_000_000).toFixed(1);
  return (
    <div className={styles.progress}>
      <ol className={styles.phases} aria-label={strings.onboarding.progress}>
        {STEPS.map((step, index) => (
          <li
            key={step}
            className={styles.phase}
            data-state={index < current ? 'done' : index === current ? 'now' : 'later'}
            aria-current={index === current ? 'step' : undefined}
          >
            {strings.onboarding.phases[step]}
            {step === 'downloading' && progress?.phase === 'downloading' && (
              <span className={styles.bytes}>
                {' '}
                {progress.total
                  ? strings.onboarding.of(mb(progress.received), mb(progress.total))
                  : strings.onboarding.mb(mb(progress.received))}
              </span>
            )}
          </li>
        ))}
      </ol>
      {progress?.phase === 'downloading' && progress.total ? (
        <progress
          className={styles.bar}
          value={progress.received}
          max={progress.total}
          aria-label={strings.onboarding.phases.downloading}
        />
      ) : null}
      <button type="button" className={styles.button} onClick={onCancel}>
        {strings.onboarding.cancel}
      </button>
    </div>
  );
}
