// ResponseViewer.tsx: an HTTP response as a report: status, headers, body.
//
// Why it exists: the response viewer (BUILD_BRIEF section 3.3, ADR 0024). The
// runner reads a copy of the body, so the code can still read its own; the
// panel says so. A JSON body is drawn with the JSON viewer's tree.
// Talks to: `JsonViewer`, `ValueTree` (through it).

import type { Preview, ResponseBody } from '@jolt/protocol';
import { ValueTree } from '../inspector/ValueTree';
import { strings } from '../strings';
import { parseJsonContainer } from './JsonViewer';
import styles from './ResponseViewer.module.css';
import type { ViewerProps } from './registry';

type Response = Extract<Preview, { kind: 'response' }>;

/**
 * Whether the response viewer can show `value`.
 * @param value the value
 */
export function isResponse(value: Preview): boolean {
  return value.kind === 'response';
}

const tone = (status: number) => (status >= 400 ? 'error' : status >= 300 ? 'muted' : 'ok');

function Body({ response, props }: { response: Response; props: ViewerProps }) {
  const body: ResponseBody = response.body;
  if (body.state === 'reading') return <p className={styles.note}>{strings.viewers.reading}</p>;
  if (body.state === 'notRead') return <p className={styles.note}>{body.reason}</p>;
  if (body.value === '') return <p className={styles.note}>{strings.viewers.emptyBody}</p>;
  const type = response.headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1];
  const tree = type?.includes('json') ? parseJsonContainer(body.value) : null;
  return (
    <>
      {tree ? (
        <ValueTree
          value={tree}
          expanded={props.expanded}
          onFetch={props.onFetch}
          label={props.label}
        />
      ) : (
        <pre className={styles.text}>{body.value}</pre>
      )}
      {body.value.length < body.length && (
        <p className={styles.note}>
          {strings.viewers.bodyCut(body.value.length, body.length, body.complete)}
        </p>
      )}
      <p className={styles.note}>{strings.viewers.bodyCopy}</p>
    </>
  );
}

/** Status line, headers and body of a `fetch` response. */
export function ResponseViewer(props: ViewerProps) {
  const { value } = props;
  if (value.kind !== 'response') return null;
  return (
    <div className={styles.report}>
      <p className={styles.status}>
        <strong data-tone={tone(value.status)}>
          {[value.status, value.statusText].filter((p) => p !== '').join(' ')}
        </strong>
        <span className={styles.url}>{value.url}</span>
      </p>
      <h3 className={styles.section}>{strings.viewers.headers}</h3>
      {value.headers.length === 0 ? (
        <p className={styles.note}>{strings.viewers.noHeaders}</p>
      ) : (
        <dl className={styles.headers}>
          {value.headers.map(([name, text], i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a header name can repeat.
            <div key={i} className={styles.header}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )}
      <h3 className={styles.section}>{strings.viewers.body}</h3>
      <Body response={value} props={props} />
    </div>
  );
}
