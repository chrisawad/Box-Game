import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: { dedupe: ["peerjs"] },
  test: {
    include: ["tests/**/*.test.ts"],
    server: { deps: { inline: ["@chrisawad/multiplayer"] } },
  },
});
