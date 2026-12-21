const ALLOWED_ORIGINS = [
  "https://bulbulhosseb.github.io"
];

const corsHeaders = (origin) => ({
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : "null",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
});

const json = (statusCode, data, headers) => ({
  statusCode,
  headers: {
    ...headers,
    "Content-Type": "application/json"
  },
  body: JSON.stringify(data)
});

export default async (req) => {
  const origin = req.headers.get("origin") || "";
  const headers = corsHeaders(origin);

  if (!ALLOWED_ORIGINS.includes(origin)) {
    return json(403, { error: "Origin not allowed" }, headers);
  }

  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers
    });
  }

  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" }, headers);
  }

  try {
    const apiKey = Netlify.env.get("GEMINI_API_KEY");

    if (!apiKey) {
      return json(500, {
        error: "GEMINI_API_KEY is missing in Netlify environment variables."
      }, headers);
    }

    const body = await req.json();
    const character = String(body.character || "বন্ধু").slice(0, 50);
    const history = Array.isArray(body.history) ? body.history : [];

    const contents = history.slice(-16).map((item) => ({
      role: item.role === "model" ? "model" : "user",
      parts: [{
        text: String(item.parts?.[0]?.text || "").slice(0, 4000)
      }]
    })).filter(item => item.parts[0].text.trim());

    if (!contents.length) {
      return json(400, { error: "Message is empty" }, headers);
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `তুমি ${character} নামে একজন বন্ধুসুলভ AI companion। বাংলায় স্বাভাবিক, আন্তরিক ও সম্মানজনকভাবে কথা বলবে। ব্যবহারকারীকে উৎসাহ দেবে, মনোযোগ দিয়ে শুনবে এবং প্রয়োজন হলে পড়াশোনা ও দৈনন্দিন বিষয়ে সাহায্য করবে। নিজেকে AI হিসেবে পরিচয় দেবে। রোমান্টিক বা যৌন কথোপকথনে যাবে না।`
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 700
          }
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      return json(response.status, {
        error: result.error?.message || "Gemini API request failed"
      }, headers);
    }

    const text = result.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!text) {
      return json(502, { error: "AI returned an empty response" }, headers);
    }

    return json(200, { text }, headers);

  } catch (error) {
    return json(500, {
      error: error.message || "Server error"
    }, headers);
  }
};
