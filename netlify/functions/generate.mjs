import { lessonTemplateText } from './lesson-template.mjs'

const json = (payload, statusCode = 200) =>
  new Response(JSON.stringify(payload), {
    status: statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })

export default async (req) => {
  if (req.method !== 'POST') {
    return json({ error: '仅支持 POST 请求' }, 405)
  }

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: '请求体不是有效的 JSON' }, 400)
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  const documentText = typeof body.documentText === 'string' ? body.documentText : ''
  if (!prompt) {
    return json({ error: '缺少 prompt 参数' }, 400)
  }

  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) {
    return json({ error: '服务端未配置 DEEPSEEK_API_KEY，请在 .env.local（本地）或 Netlify 环境变量（线上）中设置' }, 500)
  }

  try {
    const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content:
              '你是一位熟悉非物质文化遗产教育的资深教研员。请严格依据用户消息中的要求、教案模板框架与非遗资料撰写教案：所有针法、纹样、技艺细节必须忠于资料，严禁编造；资料未覆盖的史实请提醒教师向当地传承人或可靠资料核实。直接输出教案正文，不要输出任何解释性文字。',
          },
          {
            role: 'user',
            content: documentText
              ? `${prompt}\n\n${lessonTemplateText}\n\n【非遗资料】\n${documentText}`
              : `${prompt}\n\n${lessonTemplateText}\n\n【非遗资料】（未提供，请基于通用知识谨慎生成，并在教学反思中明确提示教师补充本地资料。）`,
          },
        ],
        max_tokens: 4000,
      }),
    })

    if (!response.ok) {
      const detail =
        response.status === 401
          ? 'DeepSeek API 鉴权失败，请检查服务端 DEEPSEEK_API_KEY 是否正确。'
          : response.status === 429
            ? 'DeepSeek 请求触发限流，请稍等片刻后再试。'
            : `DeepSeek API 请求失败（HTTP ${response.status}）。`
      return json({ error: detail }, 502)
    }

    const data = await response.json()
    const content = data?.choices?.[0]?.message?.content ?? ''
    if (!content.trim()) {
      return json({ error: 'DeepSeek 未返回有效内容' }, 502)
    }
    return json({ content })
  } catch {
    return json({ error: '调用 DeepSeek 服务时出现网络异常，请稍后重试。' }, 502)
  }
}
