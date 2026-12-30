/* The LLM reads the network state and replies with JSON. Our code checks every action before running it. */
const RULES = `You are the network engineer inside a routing simulator.
Reply only with JSON: {"reply":"short plain-English answer","actions":[]}.
Allowed actions:
{"type":"cut","a":"A","b":"B"}
{"type":"repair","a":"A","b":"B"}
{"type":"mode","value":"ls" or "dv"}
{"type":"poison","value":true or false}
{"type":"source","id":"A"}
{"type":"destination","id":"G"}
Use actions only when the user asks for a change. Base every fact on the given state.`;

const snapshot = () => ({
  mode, source: src, destination: dst, poisonedReverse: $('poison').checked,
  routers: nodes.map(n => n.id),
  cables: links.map(l => ({ a: l.a, b: l.b, cost: l.cost, up: l.up, packets: packets.filter(p => p.link === l).length })),
  sourceRoutes: node(src) ? routes(src) : null,
  results: stats
});

function apply(a) {
  const l = linkBetween(a.a, a.b);
  if ((a.type === 'cut' || a.type === 'repair') && l) l.up = a.type === 'repair';
  else if (a.type === 'mode' && ['ls', 'dv'].includes(a.value)) setMode(a.value);
  else if (a.type === 'poison' && typeof a.value === 'boolean') $('poison').checked = a.value;
  else if (a.type === 'source' && node(a.id)) src = a.id;
  else if (a.type === 'destination' && node(a.id)) dst = a.id;
  else return false;
  return true;
}

async function askAI(question) {
  const key = $('key').value.trim(), out = $('answer');
  if (!key) { out.textContent = 'Paste your API key first.'; return; }
  if (!question) { out.textContent = 'Type an order or question first.'; return; }
  out.textContent = 'Thinking...';
  $('send').disabled = $('diagnose').disabled = true;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent($('model').value.trim())}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: RULES }] },
        contents: [{ role: 'user', parts: [{ text: `State: ${JSON.stringify(snapshot())}\nUser: ${question}` }] }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'HTTP ' + res.status);
    const answer = JSON.parse(data.candidates[0].content.parts.map(p => p.text || '').join(''));
    const actions = Array.isArray(answer.actions) ? answer.actions : [];
    const done = actions.filter(a => a && apply(a)).length;
    drawNet(); drawTables();
    out.textContent = `${answer.reply}\n(${done} of ${actions.length} actions applied)`;
  } catch (e) {
    out.textContent = 'AI request failed: ' + e.message;
  }
  $('send').disabled = $('diagnose').disabled = false;
}
$('send').onclick = () => askAI($('ask').value.trim());
$('diagnose').onclick = () => askAI('Diagnose the network now: what is broken, how traffic is routed, and what to fix. Change nothing.');
