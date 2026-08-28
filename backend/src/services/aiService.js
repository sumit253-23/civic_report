const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

const ALLOWED_CATEGORIES = [
  "Road",
  "Garbage",
  "Water",
  "Electricity",
  "Streetlight",
  "Other",
];

const ALLOWED_PRIORITIES = ["Low", "Medium", "High", "Critical"];
const ALLOWED_DEPARTMENTS = ["Railway", "Gram Panchayat", "Nagar Nigam"];

const FALLBACK_ANALYSIS = {
  category: "Other",
  priority: "Medium",
  summary: "AI analysis is unavailable. The complaint will be reviewed by the department.",
  summaryHindi: "",
  department: null,
};

const getFallbackAnalysis = () => ({ ...FALLBACK_ANALYSIS, usedFallback: true });

const isValidAnalysis = (analysis) => {
  return (
    analysis &&
    ALLOWED_CATEGORIES.includes(analysis.category) &&
    ALLOWED_PRIORITIES.includes(analysis.priority) &&
    (analysis.department === null || ALLOWED_DEPARTMENTS.includes(analysis.department)) &&
    typeof analysis.summary === "string" &&
    analysis.summary.trim().length >= 5 &&
    analysis.summary.trim().length <= 280 &&
    typeof analysis.summaryHindi === "string" &&
    analysis.summaryHindi.trim().length <= 280
  );
};

const DEFAULT_AI_TIMEOUT_MS = 20000;

const getAiTimeoutMs = () => {
  const configuredTimeout = Number(process.env.GROQ_TIMEOUT_MS);

  return Number.isFinite(configuredTimeout) && configuredTimeout >= 1000
    ? configuredTimeout
    : DEFAULT_AI_TIMEOUT_MS;
};

const callGroq = async (body, timeoutMs = getAiTimeoutMs()) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const details = (await response.text()).slice(0, 300);
      throw new Error(`Groq API returned ${response.status}: ${details}`);
    }

    return response.json();
  } finally {
    clearTimeout(timeout);
  }
};

const analyzeIssue = async (description) => {
  if (!process.env.GROQ_API_KEY) {
    console.warn("AI analysis skipped: GROQ_API_KEY is not configured.");
    return getFallbackAnalysis();
  }

  try {
    const data = await callGroq({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
        temperature: 0,
        messages: [
          {
            role: "system",
            content:
              "Analyze civic issue descriptions. Return only the requested JSON. Do not include markdown or explanations.",
          },
          {
            role: "user",
            content: `Classify this civic issue description.\n\nDescription: ${description}\n\nUse exactly one category: Road, Garbage, Water, Electricity, Streetlight, Other.\nUse exactly one priority: Low, Medium, High, Critical.\nChoose one department: Railway, Gram Panchayat, Nagar Nigam, or null if unclear.\nWrite an English summary and a Hindi translation, each at most 180 characters.`,
          },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "civic_issue_analysis",
            strict: true,
            schema: {
              type: "object",
              properties: {
                category: { type: "string", enum: ALLOWED_CATEGORIES },
                priority: { type: "string", enum: ALLOWED_PRIORITIES },
                summary: { type: "string" },
                summaryHindi: { type: "string" },
                department: {
                  anyOf: [
                    { type: "string", enum: ALLOWED_DEPARTMENTS },
                    { type: "null" },
                  ],
                },
              },
              required: ["category", "priority", "summary", "summaryHindi", "department"],
              additionalProperties: false,
            },
          },
        },
      });

    const content = data.choices?.[0]?.message?.content;
    const analysis = JSON.parse(content);

    // The API schema helps, but local validation protects MongoDB from bad data.
    if (!isValidAnalysis(analysis)) {
      throw new Error("Groq API returned an invalid issue analysis");
    }

    return {
      category: analysis.category,
      priority: analysis.priority,
      summary: analysis.summary.trim(),
      summaryHindi: analysis.summaryHindi.trim(),
      department: analysis.department,
      usedFallback: false,
    };
  } catch (error) {
    console.error("AI issue analysis failed:", error.message);
    return getFallbackAnalysis();
  }
};

const verifyIssueImage = async (imageUrl) => {
  const fallback = {
    isRelevant: null,
    reason: "AI image verification is unavailable.",
    usedFallback: true,
  };

  if (!process.env.GROQ_API_KEY || !imageUrl) {
    return fallback;
  }

  try {
    const data = await callGroq({
      model: process.env.GROQ_VISION_MODEL || "qwen/qwen3.6-27b",
      temperature: 0,
      reasoning_effort: "none",
      reasoning_format: "hidden",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Return JSON only. Check whether the uploaded image visibly shows a civic issue such as road damage, waste, water, electricity, or a streetlight problem. Use exactly two fields: isRelevant (boolean) and reason (string). Keep reason under 160 characters.",
            },
            { type: "image_url", image_url: { url: imageUrl } },
          ],
        },
      ],
      response_format: { type: "json_object" },
    });

    const result = JSON.parse(data.choices?.[0]?.message?.content);
    if (typeof result.isRelevant !== "boolean" || typeof result.reason !== "string") {
      throw new Error("Groq API returned an invalid image verification");
    }

   return {
  isRelevant: result.isRelevant,
  reason: result.reason.trim().slice(0, 160),
  usedFallback: false,
};
} catch (error) {
  console.error("❌ AI image verification failed");
  console.error("Message:", error.message);
  console.error("Image URL:", imageUrl);

  return fallback;
}
};

const detectAiGeneratedImage = async (imageUrl) => {
  const fallback = {
    isAiGenerated: null,
    status: "unavailable",
    reason: "The AI image authenticity check is unavailable.",
    usedFallback: true,
  };

  if (!process.env.GROQ_API_KEY || !imageUrl) {
    return fallback;
  }

  try {
    const data = await callGroq({
      model: process.env.GROQ_VISION_MODEL || "qwen/qwen3.6-27b",
      temperature: 0,
      reasoning_effort: "none",
      reasoning_format: "hidden",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Return JSON only. Inspect the image for AI-generation signs such as impossible geometry, malformed text or hands, inconsistent lighting, repeating patterns, rendered artifacts, or unnatural textures. Use exactly two fields: verdict and reason. verdict must be REAL, AI_GENERATED, or UNCERTAIN. Classify as REAL only when it appears to be an original photograph; use UNCERTAIN when it is blurry, heavily edited, too small, or its authenticity cannot be verified. Keep reason under 160 characters.",
            },
            { type: "image_url", image_url: { url: imageUrl } },
          ],
        },
      ],
      response_format: { type: "json_object" },
    });

    const result = JSON.parse(data.choices?.[0]?.message?.content);
    console.log("🤖 AI IMAGE DETECTION RESULT:", result);
    if (
      !["REAL", "AI_GENERATED", "UNCERTAIN"].includes(result.verdict) ||
      typeof result.reason !== "string"
    ) {
      throw new Error("Groq API returned an invalid AI image detection result");
    }

    return {
      isAiGenerated: result.verdict === "AI_GENERATED",
      status: result.verdict.toLowerCase(),
      reason: result.reason.trim().slice(0, 160),
      usedFallback: false,
    };
  } catch (error) {
    console.error("AI-generated image detection failed:", error.message);
    return fallback;
  }
};

const answerSupportQuestion = async (question, complaints) => {
  const fallback = "I cannot access AI support right now. Please use the complaint tracking page or contact the department help desk.";

  if (!process.env.GROQ_API_KEY) {
    return { answer: fallback, usedFallback: true };
  }

  try {
    const data = await callGroq({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content: "You are the Civic Report support assistant. Give concise, helpful answers in the user's language about this Civic Report website. Tell users to use the Report Civic Issue page to submit a complaint and the Track Complaint or My Complaints page to check it. Use only the supplied complaint metadata for personal status questions. Do not suggest external websites, phone numbers, 311 services, or actions outside this application. Do not invent complaint updates, promise resolution times, or ask for passwords or personal details.",
        },
        {
          role: "user",
          content: `Question: ${question}\n\nMy complaint metadata: ${JSON.stringify(complaints)}`,
        },
      ],
    });

    const answer = data.choices?.[0]?.message?.content?.trim();
    if (!answer) {
      throw new Error("Groq API returned an empty chat response");
    }

    return { answer: answer.slice(0, 800), usedFallback: false };
  } catch (error) {
    console.error("AI support chat failed:", error.message);
    return { answer: fallback, usedFallback: true };
  }
};

module.exports = {
  analyzeIssue,
  ALLOWED_CATEGORIES,
  ALLOWED_PRIORITIES,
  ALLOWED_DEPARTMENTS,
  verifyIssueImage,
  detectAiGeneratedImage,
  answerSupportQuestion,
};
