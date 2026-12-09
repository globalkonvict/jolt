//! Moves a terminal's bytes: the shell's output to the window, typed input to the shell.
//!
//! Why it exists: reading, sending and writing must never wait on each other. A
//! shell busy writing output must not hold up typed input, and a flood of output
//! must not become a flood of tiny events. So each terminal gets three threads:
//! a reader that copies the device's bytes into a bounded queue, a pump that
//! joins a few milliseconds of reads into one `Output` event and notices the
//! exit, and a writer that delivers typed input in order. A UTF-8 character
//! split between two reads is sent whole, in the later event.
//! Talks to: `portable-pty`'s reader, writer and child, and the caller's sink.

use super::TerminalEvent;
use super::sessions::TerminalSink;
use portable_pty::Child;
use std::io::{Read, Write};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, SyncSender, channel, sync_channel};
use std::thread;
use std::time::{Duration, Instant};

/// One read from the device.
const READ_SIZE: usize = 16 * 1024;
/// Reads waiting for the pump. When full, the reader stops reading, the device
/// fills, and the shell's writes wait: a flood slows down instead of piling up here.
const QUEUED_READS: usize = 16;
/// The pump joins reads into one event up to about this size (plus one read).
const MAX_EVENT: usize = 64 * 1024;
/// How long the pump keeps joining reads after the first; typed echo waits this much at most.
const BATCH: Duration = Duration::from_millis(5);
/// How often the pump checks whether the shell exited while nothing is read.
const POLL: Duration = Duration::from_millis(50);

/// Starts a terminal's three threads. Returns where typed input goes; dropping
/// it ends the writer thread.
pub(super) fn start(
    reader: Box<dyn Read + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
    sink: TerminalSink,
) -> Sender<Vec<u8>> {
    let (chunks, queued) = sync_channel(QUEUED_READS);
    let (input, typed) = channel();
    thread::spawn(move || read(reader, chunks));
    thread::spawn(move || pump(queued, child, sink));
    thread::spawn(move || write(writer, typed));
    input
}

/// The reader thread: copies the device's bytes to the pump until the device
/// ends or the pump has gone.
fn read(mut reader: Box<dyn Read + Send>, chunks: SyncSender<Vec<u8>>) {
    let mut buffer = vec![0; READ_SIZE];
    loop {
        match reader.read(&mut buffer) {
            Ok(0) => return,
            Ok(n) => {
                if chunks.send(buffer[..n].to_vec()).is_err() {
                    return;
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => {}
            // EIO on Linux once the last program holding the terminal has gone.
            Err(_) => return,
        }
    }
}

/// The pump thread: sends what was read as `Output` events, then `Exit` once.
fn pump(queued: Receiver<Vec<u8>>, mut child: Box<dyn Child + Send + Sync>, sink: TerminalSink) {
    let mut text = Utf8Carry::default();
    let mut exited = false;
    loop {
        match queued.recv_timeout(POLL) {
            Ok(mut bytes) => {
                // Join what arrives in the next few milliseconds: a flood comes in
                // reads of a few bytes, and one event per read would swamp the window.
                let until = Instant::now() + BATCH;
                while bytes.len() < MAX_EVENT
                    && let Ok(more) =
                        queued.recv_timeout(until.saturating_duration_since(Instant::now()))
                {
                    bytes.extend(more);
                }
                let data = text.decode(&bytes);
                // shortcut: events go out as fast as the shell writes and Tauri queues them
                // without limit, so a flood the window cannot draw (`yes`) grows memory there;
                // add flow control (the window acknowledging what it drew) if that shows up.
                if !data.is_empty() {
                    sink(TerminalEvent::Output { data });
                }
            }
            // ConPTY never ends the output when the shell exits, and on Unix a
            // background job can keep the device open, so the exit is watched too.
            // After it, one more quiet poll lets the last output arrive.
            Err(RecvTimeoutError::Timeout) if exited => break,
            Err(RecvTimeoutError::Timeout) => exited = matches!(child.try_wait(), Ok(Some(_))),
            Err(RecvTimeoutError::Disconnected) => break,
        }
    }
    let code = match child.wait() {
        Ok(status) if status.signal().is_none() => Some(status.exit_code() as i32),
        _ => None,
    };
    sink(TerminalEvent::Exit { code });
}

/// The writer thread: delivers typed input in order. Ends when the terminal is
/// closed (its sender is dropped) or the shell stops reading for good.
fn write(mut writer: Box<dyn Write + Send>, typed: Receiver<Vec<u8>>) {
    for data in typed {
        if writer
            .write_all(&data)
            .and_then(|()| writer.flush())
            .is_err()
        {
            return;
        }
    }
}

/// Decodes UTF-8 across reads: a character cut off at the end of one read is
/// held back and sent whole with the next. Invalid bytes become U+FFFD.
#[derive(Debug, Default)]
struct Utf8Carry {
    /// The start of a character the next read completes; at most 3 bytes.
    held: Vec<u8>,
}

impl Utf8Carry {
    /// The text in `held` plus `bytes`, minus a character still cut off at the end.
    fn decode(&mut self, bytes: &[u8]) -> String {
        self.held.extend_from_slice(bytes);
        let mut text = String::with_capacity(self.held.len());
        let mut rest = self.held.as_slice();
        while !rest.is_empty() {
            match std::str::from_utf8(rest) {
                Ok(valid) => {
                    text.push_str(valid);
                    rest = &[];
                }
                Err(error) => {
                    let (valid, bad) = rest.split_at(error.valid_up_to());
                    text.push_str(&String::from_utf8_lossy(valid));
                    match error.error_len() {
                        Some(len) => {
                            text.push(char::REPLACEMENT_CHARACTER);
                            rest = &bad[len..];
                        }
                        // The input ended inside a character: keep it for the next read.
                        None => {
                            rest = bad;
                            break;
                        }
                    }
                }
            }
        }
        let done = self.held.len() - rest.len();
        self.held.drain(..done);
        text
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn whole_text_passes_through() {
        assert_eq!(Utf8Carry::default().decode("héllo ✓".as_bytes()), "héllo ✓");
    }

    #[test]
    fn a_character_split_across_reads_is_sent_whole_in_the_later_one() {
        let check = "✓".as_bytes(); // three bytes: E2 9C 93
        let mut carry = Utf8Carry::default();
        assert_eq!(carry.decode(&[b'a', check[0]]), "a");
        assert_eq!(carry.decode(&check[1..2]), "");
        assert_eq!(carry.decode(&[check[2], b'b']), "✓b");
    }

    #[test]
    fn invalid_bytes_become_replacement_characters() {
        let mut carry = Utf8Carry::default();
        assert_eq!(carry.decode(b"a\xffb"), "a\u{FFFD}b");
        // A character cut off by something that is not its continuation is invalid, not held.
        assert_eq!(carry.decode(b"\xe2\x9cx"), "\u{FFFD}x");
        assert!(carry.held.is_empty());
    }

    #[test]
    fn a_four_byte_character_survives_any_split() {
        let emoji = "😀".as_bytes();
        for cut in 1..emoji.len() {
            let mut carry = Utf8Carry::default();
            let first = carry.decode(&emoji[..cut]);
            assert_eq!(first + &carry.decode(&emoji[cut..]), "😀", "cut at {cut}");
        }
    }
}
