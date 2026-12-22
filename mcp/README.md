# Stellar Pathways MCP server

Lets an AI assistant query the same simulation the website uses.

| Tool | Answers |
| --- | --- |
| `get_positions` | Where are the planets on a date? |
| `get_distance` | How far apart are two bodies, and how long does light take? |
| `get_lagrange_points` | Where are L1 to L5? |
| `plan_trip` | When is the next launch to Mars or Neptune, how long is it and how much engine work does it need? |

## Setup

```
cd mcp
npm install
npm test
```

Then add it to your assistant. For Claude Code:

```
claude mcp add stellar-pathways -- node /path/to/stellar-pathways/mcp/dist/server.js
```
