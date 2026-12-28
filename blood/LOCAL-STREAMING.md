# Live updates over Orca's private local socket

A program on the same computer can keep a connection to Orca open and get changes as they happen. Before this change the socket answered `requires a streaming transport`.

**Commit to take: `ccdfaf5965`.** It touches only `src/main/runtime/rpc/` and can be cherry-picked alone.

## Connect

1. Read `orca-runtime.json` in the server's data folder. Take `authToken`, `runtimeId` and the `endpoint` of the transport whose `kind` is `unix` (`named-pipe` on Windows). Read it again after every lost connection: a restarted server has a new socket and token.
2. Connect and write one JSON object on one line. `"stream": true` asks for many answers.

```json
{
  "id": "1",
  "authToken": "…",
  "method": "terminal.subscribe",
  "stream": true,
  "params": {
    "terminal": "term_…",
    "client": { "id": "my-app", "type": "desktop" },
    "viewport": { "cols": 120, "rows": 40 }
  }
}
```

3. Read lines. Every event has your `id`:

```json
{
  "id": "1",
  "ok": true,
  "result": { "type": "data", "chunk": "hello\r\n" },
  "_meta": { "runtimeId": "…" }
}
```

- `"ok": false` is a refusal and ends the stream. So does `"type": "end"`.
- Skip lines without `ok`, such as `{"_keepalive":true}`, and event types you do not know.
- **To stop, close the connection.** Use one connection per stream.
- Read all the time. Orca drops a client that leaves more than 16 MB unread.

## What may stream

| Method                           | Params                     | Events                                                                                                                     |
| -------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `session.tabs.subscribeAll`      | `{}`                       | `snapshots` once with every workspace, then `updated` with one workspace's full tab list (`removed: true` when it is gone) |
| `agentSession.subscribeStatus`   | `{}`                       | `snapshot` once with every chat, then `status` for one chat or `removed`                                                   |
| `agentSession.subscribe`         | the chat, as in the window | one chat's messages                                                                                                        |
| `runtime.clientEvents.subscribe` | `{}`                       | `ready`, then small notices such as `reposChanged` and `worktreesChanged`: read `repo.list` or `worktree.list` again       |
| `terminal.subscribe`             | terminal, client, viewport | below                                                                                                                      |

Any other method with `"stream": true` gets its usual single answer. `browser.screencast` still streams only from Orca's browser helper process.

The access checks are the ones every local call already had: the token, a server that is shutting down, and the limits on a bot's look-around and tidy-up runs. The last one did not cover streams before; it does now, on every connection.

## A terminal

The handle is the `terminal` field of a `terminal` tab in `session.tabs.subscribeAll`.

- `scrollback` comes first: feed `serialized` (terminal codes) to a fresh emulator. If it is missing, use `lines`. Drop whatever your emulator answers while it replays this.
- `data` is new output. Answers your emulator gives to this go back with `terminal.send` and `"inputKind":"query-reply"`. While your stream is open Orca leaves those answers to you.
- `fit-override-changed` says another device set the size.
- **Type** with `terminal.send` `{terminal, text, client}`, a normal single call. Send the raw keys, with Enter as `\r`. Do not use `"enter": true` for typing: the server then waits 500 ms. Send the next one after the answer to the last, or keys can swap places.
- **Resize** with `terminal.updateViewport` `{terminal, client, viewport, claim: true}` and the same `client.id` as the stream. The smallest size is 20 by 8. When the stream closes, the size goes back to whoever else shows the terminal.

[`live/wire.blood`](live/wire.blood) is a complete client in about 150 lines.
