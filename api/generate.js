const STYLE_PROMPTS = {
  "moody-forest": "a moody, atmospheric forest with fog drifting between dark pine trees, muted green and blue tones, cinematic natural lighting, empty of people",
  "neon-city": "a neon-lit city street at night, wet pavement reflecting pink and cyan signage, cyberpunk atmosphere, empty of people",
  "dreamy-clouds": "a dreamy sky full of soft pastel clouds at golden hour, ethereal light, soft focus, ambient glow, empty of people",
  "vintage-film": "a sun-faded vintage film photograph background, warm grain, light leaks, 1970s color palette, empty scene, no people",
  "golden-desert": "a vast desert at golden hour, long shadows over rippled sand dunes, warm amber light, empty of people",
  "storm-sea": "a dramatic stormy sea with dark rolling waves and heavy clouds, moody teal and grey palette, empty of people",
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).send("Method not allowed");
    return;
  }

  const apiKey = process.env.STABILITY_API_KEY;
  if (!apiKey) {
    res.status(500).send("Server is missing STABILITY_API_KEY.");
    return;
  }

  const style = req.body && req.body.style;
  const prompt = STYLE_PROMPTS[style];
  if (!prompt) {
    res.status(400).send("Unknown scene style.");
    return;
  }

  const form = new FormData();
  form.append("prompt", prompt);
  form.append("aspect_ratio", "1:1");
  form.append("output_format", "png");

  let stabilityRes;
  try {
    stabilityRes = await fetch("https://api.stability.ai/v2beta/stable-image/generate/core", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "image/*",
      },
      body: form,
    });
  } catch (err) {
    res.status(502).send("Could not reach the image generation service.");
    return;
  }

  if (!stabilityRes.ok) {
    const detail = await stabilityRes.text().catch(() => "");
    res.status(stabilityRes.status).send(detail || "Scene generation failed.");
    return;
  }

  const buffer = Buffer.from(await stabilityRes.arrayBuffer());
  res.setHeader("Content-Type", "image/png");
  res.status(200).send(buffer);
}
