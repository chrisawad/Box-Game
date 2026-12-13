# Boxes multiplayer

Boxes uses the versioned [multiplayer package](https://github.com/chrisawad/Tic-Tac-Toe/tree/1a57ba80bfa6e3d6fa31951dc7f350963c8d21c9/src/multiplayer) maintained in Tic-Tac-Toe. The dependency targets the package subdirectory at one commit. A separate Tic-Tac-Toe checkout is unnecessary.

The Boxes integration stays in [online.ts](../online.ts) and [room-storage.ts](../room-storage.ts). It preserves six-character invites, the existing wire protocol, local storage keys, and board-specific queues.

Update the commit pin in `package.json` and run `pnpm install` when adopting another package release. Run both test suites and commit the lockfile. The [security guide](SECURITY.md) describes the shared relay.
