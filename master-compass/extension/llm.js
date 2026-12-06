/* One way to ask a model, for the site (apply.js) and for the extension's panel.
 * Two providers, each with the applicant's own API key: Google Gemini and Anthropic Claude.
 * No library and no server in between: the browser talks to the provider directly.
 *
 * MC_LLM.models(cfg)                  -> the model ids this key can use
 * MC_LLM.ask(cfg, system, parts, opt) -> the text of the answer
 *   cfg   = { provider: "gemini" | "claude", key, model }
 *   parts = [{ text }, { mime, data }]   data is base64: an image or a PDF
 *   opt   = { json: true }  the answer must be JSON (enforced on Gemini, asked for in the prompt on Claude)
 *           { temperature }  Gemini only; the current Claude API version rejects it
 */
(function (root) {
  "use strict";
  const GEMINI = "https://generativelanguage.googleapis.com/v1beta/";
  const CLAUDE = "https://api.anthropic.com/v1/";
  const CLAUDE_DEFAULT = "claude-opus-5-5";
  // Models whose safety classifiers can decline a request: let the API pass such a request on to another model.
  const WITH_FALLBACK = /^claude-(fable-5-[12]|opus-5(-5)?|sonnet-5-5)$/;

  async function read(r) {
    let j = {};
    try { j = await r.json(); } catch (e) { /* an error page that is not JSON */ }
    if (!r.ok) throw new Error((j.error && j.error.message) || String(r.status));
    return j;
  }
  // A page in a browser is not where Anthropic expects a key to live, so the API asks for this header
  // before it answers one. Here the key is the applicant's own and stays in their browser.
  const claudeHeaders = (key, beta) => ({
    "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2026-10-21",
    "anthropic-dangerous-direct-browser-access": "true", ...(beta ? { "anthropic-beta": beta } : {}),
  });

  async function models(cfg) {
    if (cfg.provider === "claude") {
      const j = await read(await fetch(CLAUDE + "models?limit=1000", { headers: claudeHeaders(cfg.key) }));
      return (j.data || []).map((m) => m.id).filter((id) => typeof id === "string");
    }
    const j = await read(await fetch(GEMINI + "models?pageSize=200", { headers: { "x-goog-api-key": cfg.key } }));
    return (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => m.name);
  }

  async function askClaude(cfg, system, parts) {
    // Files first, then the text that says what to do with them.
    const content = [
      ...parts.filter((p) => p.data).map((p) => (p.mime === "application/pdf"
        ? { type: "document", source: { type: "base64", media_type: p.mime, data: p.data } }
        : { type: "image", source: { type: "base64", media_type: p.mime, data: p.data } })),
      ...parts.filter((p) => p.text).map((p) => ({ type: "text", text: p.text })),
    ];
    const body = { model: cfg.model, max_tokens: 16000, system, messages: [{ role: "user", content }] };
    const send = (fallback) => fetch(CLAUDE + "messages", {
      method: "POST", headers: claudeHeaders(cfg.key, fallback ? "server-side-fallback-2026-07-01" : ""),
      body: JSON.stringify(fallback ? { ...body, fallbacks: "default" } : body),
    });
    let j;
    if (WITH_FALLBACK.test(cfg.model)) {
      try { j = await read(await send(true)); } catch (e) {
        // An account or a platform without the fallback feature: ask again without it. Any other error stands.
        if (!/fallback|beta/i.test(e.message)) throw e;
        j = await read(await send(false));
      }
    } else j = await read(await send(false));
    if (!j || !Array.isArray(j.content)) throw new Error("the answer was empty");
    if (j.stop_reason === "refusal") throw new Error("the model declined this request");
    if (j.stop_reason === "max_tokens") throw new Error("the answer was cut off before it was finished");
    // After a hand-over to another model, what the first one had begun stays in the answer: read only what follows.
    const from = j.content.map((b) => b.type).lastIndexOf("fallback") + 1;
    return j.content.slice(from).filter((b) => b.type === "text").map((b) => b.text || "").join("");
  }

  async function askGemini(cfg, system, parts, opt) {
    const generationConfig = {};
    if (typeof opt.temperature === "number") generationConfig.temperature = opt.temperature;
    if (opt.json) generationConfig.responseMimeType = "application/json";
    const j = await read(await fetch(`${GEMINI}${cfg.model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: parts.map((p) => (p.data ? { inlineData: { mimeType: p.mime, data: p.data } } : { text: p.text })) }],
        generationConfig,
      }),
    }));
    const c = ((j && j.candidates) || [])[0];
    if (j && j.promptFeedback && j.promptFeedback.blockReason) throw new Error("the provider blocked this request (" + j.promptFeedback.blockReason + ")");
    if (c && c.finishReason === "MAX_TOKENS") throw new Error("the answer was cut off before it was finished");
    const text = ((c && c.content && c.content.parts) || []).map((x) => x.text || "").join("");
    if (!text && c && c.finishReason && c.finishReason !== "STOP") throw new Error("the provider stopped the answer (" + c.finishReason + ")");
    return text;
  }

  const ask = (cfg, system, parts, opt) => (cfg.provider === "claude" ? askClaude(cfg, system, parts) : askGemini(cfg, system, parts, opt || {}));

  /** The JSON in an answer, with or without a code fence or a sentence around it. */
  function parseJson(text) {
    const t = String(text).replace(/^\s*```(?:json)?/, "").replace(/```\s*$/, "").trim();
    if (!t) throw new Error("the answer was empty");
    try { return JSON.parse(t); } catch (e) {
      const a = t.indexOf("{"), b = t.lastIndexOf("}");
      if (a < 0 || b <= a) throw e;
      return JSON.parse(t.slice(a, b + 1));
    }
  }

  // The settings both pages keep: { provider, key, model } for Gemini (as before), ckey and cmodel for Claude.
  const cfgOf = (ai) => (ai.provider === "claude" ? { provider: "claude", key: ai.ckey || "", model: ai.cmodel || "" } : { provider: "gemini", key: ai.key || "", model: ai.model || "" });
  const maker = (provider) => (provider === "claude" ? "Anthropic" : "Google");

  const api = { models, ask, parseJson, cfgOf, maker, CLAUDE_DEFAULT };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MC_LLM = api;
})(typeof window !== "undefined" ? window : globalThis);
