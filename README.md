# NetHeal: Self-Healing Network Simulator
Computer Networks mini project comparing two routing methods. HTML, CSS, JavaScript and SVG.

## How it works
- **Dijkstra (link state):** each router knows the full map and finds shortest paths. Flooding delay is not simulated, so it reacts instantly.
- **Distance Vector (Bellman-Ford):** each router only hears its neighbours' tables, once per round (0.9 s).
- **Cable cost:** based on length.
- **Packets:** TTL of 16 hops. A cable slows above 4 packets and drops new ones at 8.
- **Unreachable:** cost 32 or more.

## Demo
1. Mesh network: cut a cable on the packets' path and watch them reroute.
2. Count-to-infinity demo: cut cable B-C and watch A's cost to C climb.
3. Repair it, tick Poisoned reverse, wait, cut again: the loop is avoided.
4. Press Reset results, run each method the same way, and compare the table.

## Viva questions
- *Why count to infinity?* A and B each believe the other still has a route.
- *Does poisoned reverse always fix it?* No, loops of three or more routers can still occur.
- *Which real protocols use these?* OSPF uses link state; RIP uses distance vector.

## Limitations
A simplified model: no real protocol messages or bandwidth units.

## AI network engineer
Uses the Gemini API to turn plain English into simulator actions and to explain faults. The LLM does **not** do the routing; Dijkstra and Distance Vector do. Its actions are checked against an allowed list.

- Create a free key in Google AI Studio and paste it into the page. Never commit it to GitHub.
- If the model is busy or rate limited, try `gemini-3.5-flash-lite`.
- The network state and your question are sent to Google.
