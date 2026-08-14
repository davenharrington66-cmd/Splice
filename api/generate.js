const SCENE_PROMPTS = {
  "moody-forest": "a moody, atmospheric forest with fog drifting between dark pine trees, muted green and blue tones, cinematic natural lighting, empty of people",
  "neon-city": "a neon-lit city street at night, wet pavement reflecting pink and cyan signage, cyberpunk atmosphere, empty of people",
  "dreamy-clouds": "a dreamy sky full of soft pastel clouds at golden hour, ethereal light, soft focus, ambient glow, empty of people",
  "vintage-film": "a sun-faded vintage film photograph background, warm grain, light leaks, 1970s color palette, empty scene, no people",
  "golden-desert": "a vast desert at golden hour, long shadows over rippled sand dunes, warm amber light, empty of people",
  "storm-sea": "a dramatic stormy sea with dark rolling waves and heavy clouds, moody teal and grey palette, empty of people",
};

const STRUCTURE_PROMPTS = {
  "toy-figurine": "a highly detailed collectible toy action figure of the subject, glossy plastic material, visible joint seams, studio product photography, softbox lighting, blister pack packaging faintly visible in the background",
  "ballroom-1920s": "the subject transported into a glamorous 1920s ballroom, art deco interior, sepia and gold tones, flapper-era fashion, ornate chandeliers, vintage film grain",
  "y2k-camcorder": "a Y2K era camcorder still frame of the subject, onscreen timestamp in the corner, slight fisheye distortion, oversaturated colors, low-fi analog video grain, early 2000s home video aesthetic",
};

const MAX_IMAGE_BYTES = 9 * 1024 * 1024;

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

  const body = req.body || {};
  const mode = body.mode === "style" ? "style" : "scene";

  if (mode === "scene") {
    const prompt = SCENE_PROMPTS[body.style];
    if (!prompt) {
      res.status(400).send("Unknown scene style.");
      return;
    }
    const form = new FormData();
    form.append("prompt", prompt);
    form.append("aspect_ratio", "1:1");
    form.append("output_format", "png");
    await proxyToStability(res, apiKey, "https://api.stability.ai/v2beta/stable-image/generate/core", form);
    return;
  }

  const prompt = STRUCTURE_PROMPTS[body.style];
  if (!prompt) {
    res.status(400).send("Unknown style preset.");
    return;
  }
  if (!body.image || typeof body.image !== "string") {
    res.status(400).send("Missing source image.");
    return;
  }

  let imageBuffer;
  try {
    imageBuffer = Buffer.from(body.image, "base64");
  } catch (err) {
    res.status(400).send("Invalid image data.");
    return;
  }
  if (imageBuffer.length === 0 || imageBuffer.length > MAX_IMAGE_BYTES) {
    res.status(413).send("Image too large.");
    return;
  }

  const form = new FormData();
  form.append("prompt", prompt);
  form.append("control_strength", "0.55");
  form.append("output_format", "png");
  form.append("image", new Blob([imageBuffer], { type: "image/jpeg" }), "source.jpg");

  await proxyToStability(res, apiKey, "https://api.stability.ai/v2beta/stable-image/control/structure", form);
}

async function proxyToStability(res, apiKey, url, form) {
  let stabilityRes;
  try {
    stabilityRes = await fetch(url, {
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
    res.status(stabilityRes.status).send(detail || "Generation failed.");
    return;
  }

  const buffer = Buffer.from(await stabilityRes.arrayBuffer());
  res.setHeader("Content-Type", "image/png");
  res.status(200).send(buffer);
}
