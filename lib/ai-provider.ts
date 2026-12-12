export interface AIRequestOptions {
    systemPrompt: string;
    userPrompt: string;
    timeoutMs?: number;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export async function askUniversalAI({
    systemPrompt,
    userPrompt,
    timeoutMs = 20000,
    history = [],
}: AIRequestOptions): Promise<string | null> {
    const apiKey = process.env.AI_API_KEY?.trim();
    const customModel = process.env.AI_MODEL?.trim();
    const provider = process.env.AI_PROVIDER?.trim().toLowerCase();

    if (!apiKey || apiKey === 'ollama' || provider === 'ollama') {
        return null; // Direct fallback to local rule engine
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        // 1. GOOGLE GEMINI API (Key starts with "AIza" or AI_PROVIDER="gemini")
        if (provider === 'gemini' || apiKey.startsWith('AIza')) {
            const model = customModel || 'gemini-2.5-flash';
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

            // Build multi-turn contents for Gemini
            const geminiContents = [
                ...history.slice(-6).map((h) => ({
                    role: h.role === 'assistant' ? 'model' : 'user',
                    parts: [{ text: h.content }],
                })),
                {
                    role: 'user',
                    parts: [{ text: userPrompt }],
                },
            ];

            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                    systemInstruction: {
                        parts: [{ text: systemPrompt }],
                    },
                    contents: geminiContents,
                    generationConfig: {
                        temperature: 0.3,
                        maxOutputTokens: 450,
                    },
                }),
            });

            if (!res.ok) {
                const errText = await res.text();
                console.error('Gemini API error:', res.status, errText);
                return null;
            }

            const data = await res.json();
            return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
        }

        // 2. NVIDIA NIM API (Key starts with "nvapi-" or AI_PROVIDER="nvidia")
        if (provider === 'nvidia' || apiKey.startsWith('nvapi-')) {
            const endpoint =
                process.env.AI_BASE_URL?.trim() ||
                'https://integrate.api.nvidia.com/v1/chat/completions';
            const model = customModel || 'google/gemma-4-31b-it';

            return await callOpenAICompatible({
                endpoint,
                apiKey,
                model,
                systemPrompt,
                userPrompt,
                history,
                signal: controller.signal,
            });
        }

        // 3. GROQ CLOUD API (Key starts with "gsk_" or AI_PROVIDER="groq")
        if (provider === 'groq' || apiKey.startsWith('gsk_')) {
            const model = customModel || 'openai/gpt-oss-120b';
            return await callOpenAICompatible({
                endpoint: 'https://api.groq.com/openai/v1/chat/completions',
                apiKey,
                model,
                systemPrompt,
                userPrompt,
                history,
                signal: controller.signal,
            });
        }

        // 4. OPENROUTER API (Key starts with "sk-or-" or AI_PROVIDER="openrouter")
        if (provider === 'openrouter' || apiKey.startsWith('sk-or-')) {
            const model = customModel || 'meta-llama/llama-3.3-70b-instruct:free';
            return await callOpenAICompatible({
                endpoint: 'https://openrouter.ai/api/v1/chat/completions',
                apiKey,
                model,
                systemPrompt,
                userPrompt,
                history,
                signal: controller.signal,
                extraHeaders: {
                    'HTTP-Referer': 'https://yantrashri.vercel.app',
                    'X-Title': 'Yantrashri Billing POS',
                },
            });
        }

        // 5. NARAROUTER API (Key starts with "sk-nry-" or AI_PROVIDER="nara")
        if (provider === 'nara' || apiKey.startsWith('sk-nry-')) {
            const endpoint =
                process.env.AI_BASE_URL?.trim() ||
                'https://router.bynara.id/v1/chat/completions';
            const model = customModel || 'default';

            return await callOpenAICompatible({
                endpoint,
                apiKey,
                model,
                systemPrompt,
                userPrompt,
                history,
                signal: controller.signal,
            });
        }

        // 6. ANY OTHER OPENAI-COMPATIBLE API (OpenAI, DeepSeek, Mistral, Together, etc.)
        const customBaseUrl =
            process.env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1/chat/completions';
        const fallbackModel = customModel || 'gpt-4o-mini';

        return await callOpenAICompatible({
            endpoint: customBaseUrl,
            apiKey,
            model: fallbackModel,
            systemPrompt,
            userPrompt,
            history,
            signal: controller.signal,
        });
    } catch (error) {
        console.error('Universal AI call failed, using offline fallback:', error);
        return null;
    } finally {
        clearTimeout(timer);
    }
}

async function callOpenAICompatible({
    endpoint,
    apiKey,
    model,
    systemPrompt,
    userPrompt,
    history = [],
    signal,
    extraHeaders = {},
}: {
    endpoint: string;
    apiKey: string;
    model: string;
    systemPrompt: string;
    userPrompt: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    signal: AbortSignal;
    extraHeaders?: Record<string, string>;
}): Promise<string | null> {
    const isNvidia = endpoint.includes('nvidia.com');
    const isReasoningGroq =
        endpoint.includes('groq.com') &&
        (model.includes('gpt-oss') || model.includes('qwen3'));

    const messages = [
        { role: 'system', content: systemPrompt },
        ...history.slice(-6).map((h) => ({
            role: h.role,
            content: h.content,
        })),
        { role: 'user', content: userPrompt },
    ];

    const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            ...extraHeaders,
        },
        signal,
        body: JSON.stringify({
            model,
            messages,
            temperature: 0.3,
            max_tokens: 1200,
            ...(isNvidia ? { chat_template_kwargs: { enable_thinking: false } } : {}),
            ...(isReasoningGroq ? { reasoning_effort: 'low' } : {}),
        }),
    });

    if (!res.ok) {
        const errText = await res.text();
        console.error('OpenAI-compatible API error:', res.status, errText);
        return null;
    }

    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
}
