import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ArrowDown, ArrowUpRight, Check, Clipboard, Feather, LoaderCircle, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import qiangxiuText from '../data/羌绣.txt?raw'
import zangzhiText from '../data/藏织.txt?raw'
import bobasengenText from '../data/博巴森根.txt?raw'
import yangpiText from '../data/羊皮鼓舞.txt?raw'
import jianzhiText from '../data/剪纸.txt?raw'

const projects = ['剪纸', '羌绣', '藏织', '博巴森根'] as const
const subjects = ['艺术', '语文'] as const
const gradeLevels = ['小学一年级', '小学二年级', '小学三年级', '小学四年级', '小学五年级', '小学六年级'] as const
const requiredHeadings = ['基本信息', '教材分析', '学情分析', '教学目标', '教学重点', '教学难点', '教学方法', '教学策略及设计思路', '教学流程', '教学环节与时间安排', '板书设计', '教学反思与评价设计']
const headingPattern = /^(?:#{1,3}\s*)?(?:[一二三四五六七八九十]+[、.．]\s*)?(AI助教推荐：课堂导入素材|课堂导入素材|基本信息|教材分析|学情分析|教学目标|教学重点|教学难点|教学方法|教学策略及设计思路|教学策略与设计思路|教学流程|教学环节与时间安排|板书设计|教学反思与评价设计|教学反思)\s*[:：]?\s*$/

const heritageDocs: Record<string, string> = {
  '剪纸': jianzhiText,
  '羌绣': qiangxiuText,
  '藏织': zangzhiText,
  '博巴森根': bobasengenText,
}

type LessonBlock = { title: string; body: string }
type PptSlide = { title: string; points: string[]; visual: string }
type GalleryItem = { title?: string; image_url?: string; description?: string }
type TextbookRow = { grade?: string | null; textbook_name?: string | null; subject?: string | null; integration_point?: string | null; volume?: string | null; related_pattern?: string | null; standard?: string | null }

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '')
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

const MAX_KEYWORD_LENGTH = 15

function clampKeyword(raw: string) {
  const cleaned = raw
    .replace(/^[-•·*]\s*/, '')
    .trim()
    .replace(/[。；;，,、]$/, '')
  return Array.from(cleaned).slice(0, MAX_KEYWORD_LENGTH).join('')
}

function parseSlides(text: string): PptSlide[] {
  return text
    .replace(/```[a-zA-Z]*\r?\n?/g, '')
    .split(/\r?\n\s*-{3,}\s*\r?\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const lines = chunk.split('\n').map((line) => line.trim()).filter(Boolean)
      const rawTitle = (lines[0] ?? '')
        .replace(/^#+\s*/, '')
        .replace(/^第[一二三四五六七八九十\d]+页\s*[：:]\s*/, '')
        .replace(/^[一二三四五六七八九十\d]+[、.．]\s*/, '')
      const title = Array.from(rawTitle.trim()).slice(0, 20).join('')
      const points: string[] = []
      let visual = ''
      for (const line of lines.slice(1)) {
        const cleaned = line.replace(/^[-•·*]\s*/, '').trim()
        if (!cleaned) continue
        const visualMatch = cleaned.match(/^【?画面提示】?\s*[：:]\s*(.*)$/) || cleaned.match(/^视觉建议\s*[：:]\s*(.*)$/)
        if (visualMatch) {
          visual = visualMatch[1].trim()
          continue
        }
        if (/^要点\s*[：:]?$/.test(cleaned)) continue
        points.push(clampKeyword(cleaned))
      }
      return { title, points: points.slice(0, 3), visual }
    })
    .filter((slide) => slide.title)
}

function buildOutlineText(slides: PptSlide[]) {
  return slides
    .map((slide, index) => {
      const lines = [`第${index + 1}页：${slide.title}`, '要点：', ...slide.points]
      if (slide.visual) lines.push(`【画面提示】：${slide.visual}`)
      return lines.join('\n')
    })
    .join('\n\n---\n\n')
}

function splitLesson(text: string): LessonBlock[] {
  const blocks: LessonBlock[] = []
  let current: LessonBlock | undefined
  for (const line of text.split('\n')) {
    const heading = line.trim().match(headingPattern)
    if (heading) {
      current = { title: heading[1].replace('AI助教推荐：', ''), body: '' }
      blocks.push(current)
    } else if (current) {
      current.body += `${current.body ? '\n' : ''}${line}`
    }
  }
  return blocks.map((block) => {
    let formattedBody = block.body.trim()
    // 分号后的并列要点：换行并加粗小标题（如"；艺术表现："）
    formattedBody = formattedBody.replace(/([；;])\s*([\u4e00-\u9fa5]{2,6}[：:])/g, '$1\n\n**$2**')
    // 分号/句号后的步骤序号（如"2. 示范"）换行分段
    formattedBody = formattedBody.replace(/([；;。])\s*(?=\d{1,2}[.．、])/g, '$1\n\n')
    // 段首的步骤标签加粗（如"1. 导入（5分钟）："）
    formattedBody = formattedBody.replace(/(^|\n)(\d{1,2}[.．、][^\n：:]{1,20}[：:])/g, '$1**$2**')
    // 段首的要点标签加粗（如"审美感知：""重点："）
    formattedBody = formattedBody.replace(/(^|\n)([\u4e00-\u9fa5]{2,6}[：:])/g, '$1**$2**')
    return { ...block, body: formattedBody }
  }).filter((block) => block.body)
}

function renderWithBold(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**')
      ? <strong key={index} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>
      : part,
  )
}

// 识别正文中的 Markdown 图片 ![标题](链接) 并渲染为可显示的图片卡片
function renderRichText(text: string) {
  return text.split(/(!\[[^\]]*\]\([^)\s]+\))/g).map((segment, index) => {
    const imgMatch = segment.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/)
    if (imgMatch) {
      const [, alt, src] = imgMatch
      return (
        <span key={index} className="my-3 block overflow-hidden rounded-xl border border-border bg-background">
          <img src={src} alt={alt || '教学素材图片'} loading="lazy" className="max-h-[380px] w-full bg-muted object-contain" />
          {alt ? <span className="block bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground">{alt}</span> : null}
        </span>
      )
    }
    return <Fragment key={index}>{renderWithBold(segment)}</Fragment>
  })
}

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: '以美为桥·非遗入课' },
      { name: 'description', content: '为美术课堂连接非遗文化与创意实践。' },
    ],
  }),
  component: Home,
})

function Home() {
  const [heritage, setHeritage] = useState<(typeof projects)[number]>('剪纸')
  const [subject, setSubject] = useState<string>('艺术')
  const [topic, setTopic] = useState('') // 备课主题已移除输入框，由课文名或非遗项目自动派生
  const [audience, setAudience] = useState('小学一年级')
  const [volume, setVolume] = useState<'上册' | '下册'>('上册')
  const [goalFramework, setGoalFramework] = useState<'三维目标' | '核心素养'>('三维目标')
  const [lesson, setLesson] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [draftScript, setDraftScript] = useState('')
  const [draftLoading, setDraftLoading] = useState(false)
  const [draftError, setDraftError] = useState('')
  const [draftCopied, setDraftCopied] = useState(false)
  const [pptCopied, setPptCopied] = useState(false)
  const [slides, setSlides] = useState<PptSlide[]>([])
  const [pptLoading, setPptLoading] = useState(false)
  const [pptError, setPptError] = useState('')
  const [resultTab, setResultTab] = useState<'lesson' | 'script' | 'ppt' | 'gallery'>('lesson')
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([])
  const [galleryLoading, setGalleryLoading] = useState(false)
  const [galleryError, setGalleryError] = useState('')
  const [galleryLoaded, setGalleryLoaded] = useState(false)
  const [textbookRows, setTextbookRows] = useState<TextbookRow[]>([])
  const [textbookName, setTextbookName] = useState('')
  const [matchedMaterials, setMatchedMaterials] = useState<GalleryItem[]>([])

  // 拉取教材映射表，驱动「学科 / 年级 / 课文名」级联下拉
  const fetchTextbookMapping = async () => {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/textbook_mapping?select=grade,textbook_name,subject,integration_point,volume,standard`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data: TextbookRow[] = await res.json()
      const rows = Array.isArray(data) ? data : []
      setTextbookRows(rows)
      if (rows.length) {
        const subs = Array.from(new Set(rows.map((row) => row.subject).filter((item): item is string => !!item)))
        const nextSubject = subs.includes(subject) ? subject : subs[0]
        if (nextSubject !== subject) setSubject(nextSubject)
        const grades = Array.from(new Set(rows.filter((row) => !row.subject || row.subject === nextSubject).map((row) => row.grade).filter((item): item is string => !!item)))
        if (grades.length && !grades.includes(audience)) setAudience(grades[0])
      }
    } catch {
      toast.error('教材映射表加载失败，表单将使用默认选项。')
    }
  }

  useEffect(() => {
    void fetchTextbookMapping()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const generateLesson = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setLesson('')
    setDraftScript('')
    setDraftError('')
    setSlides([])
    setPptError('')
    setResultTab('lesson')
    setMatchedMaterials([])
    try {
      // 选中课文名时：实时查询融合切入点与关联图案；无论是否有课文名，都从 jianzhi_data 匹配剪纸图文素材
      let integrationPoint = selectedTextbook?.integration_point ?? ''
      let standardEntry = selectedTextbook?.standard ?? ''
      let materials: GalleryItem[] = []
      if (SUPABASE_URL && SUPABASE_ANON_KEY) {
        const supaHeaders = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }
        // related_pattern 形如「剪纸-兔子,剪纸-老虎」：切分成素材名数组（去首尾空格）
        let patternNames: string[] = []
        if (textbookName) {
          try {
            const mapRes = await fetch(`${SUPABASE_URL}/rest/v1/textbook_mapping?select=integration_point,related_pattern,standard&textbook_name=eq.${encodeURIComponent(textbookName)}&or=(volume.eq.${encodeURIComponent(volume)},volume.is.null)`, { headers: supaHeaders })
            if (mapRes.ok) {
              const rows: TextbookRow[] = await mapRes.json()
              if (Array.isArray(rows) && rows[0]) {
                if (rows[0].integration_point) integrationPoint = rows[0].integration_point
                if (rows[0].standard) standardEntry = rows[0].standard
                patternNames = (rows[0].related_pattern ?? '').split(',').map((name) => name.trim()).filter(Boolean)
              }
            }
          } catch {
            // 查询失败时回退到页面已缓存的数据
          }
        }
        try {
          if (patternNames.length) {
            // 等价于 supabase.from('jianzhi_data').select('*').in('title', patternNames)：一次性取回多张素材
            const inFilter = patternNames.map((name) => `"${name.replace(/"/g, '""')}"`).join(',')
            const jzRes = await fetch(`${SUPABASE_URL}/rest/v1/jianzhi_data?select=title,image_url,description&title=in.(${encodeURIComponent(inFilter)})`, { headers: supaHeaders })
            if (jzRes.ok) {
              const rows: GalleryItem[] = await jzRes.json()
              materials = (Array.isArray(rows) ? rows : []).filter((row) => row.image_url)
            }
          }
          if (!materials.length) {
            // 回退：related_pattern 未配置或没查到时，按课文名/切入点关键词匹配
            const jzRes = await fetch(`${SUPABASE_URL}/rest/v1/jianzhi_data?select=title,image_url,description&or=(volume.eq.${encodeURIComponent(volume)},volume.is.null)`, { headers: supaHeaders })
            if (jzRes.ok) {
              const rows: GalleryItem[] = await jzRes.json()
              const all = (Array.isArray(rows) ? rows : []).filter((row) => row.image_url)
              const keywords = [textbookName, ...integrationPoint.split(/[、，,；;。\s]+/)]
                .map((word) => word.trim())
                .filter((word) => word.length >= 2)
              const matched = all.filter((row) => {
                const haystack = `${row.title ?? ''} ${row.description ?? ''}`
                return keywords.some((word) => haystack.includes(word))
              })
              materials = (matched.length ? matched : all).slice(0, 8)
            }
          }
        } catch {
          // 素材查询失败时按无素材继续生成
        }
        if (materials.length) toast.success(`已匹配到 ${materials.length} 条剪纸素材，将嵌入教案。`)
      }
      // 供左侧「素材展示区」渲染（无匹配关键词时展示全部素材）
      setMatchedMaterials(materials)
      const materialsBlock = materials.length
        ? `\n\n【剪纸图文素材】（共 ${materials.length} 条；图片链接必须原样使用，禁止改写、缩写或虚构）\n${materials.map((item, index) => `${index + 1}. 《${item.title ?? '未命名素材'}》${item.description ? `：${item.description}` : ''}\n   图片：![${item.title ?? '素材'}](${item.image_url})`).join('\n')}\n`
        : ''
      const subjectFocus = subject === '语文'
        ? '本课为语文学科，教学目标须对应语文课标核心素养（文化自信、语言运用、思维能力、审美创造），围绕非遗文本展开识字与写字、阅读与鉴赏、表达与交流等语言实践活动，兼顾口语交际与书面表达训练。'
        : '本课为艺术学科，教学目标须对应艺术课标核心素养（审美感知、艺术表现、创意实践、文化理解），突出观察感知、动手实践与文化理解。'
      // 教学目标框架二选一：三维目标（模板默认四标签）或学科核心素养分条
      const coreCompetencies = subject === '语文'
        ? '文化自信、语言运用、思维能力、审美创造'
        : '审美感知、艺术表现、创意实践、文化理解'
      const goalInstruction = goalFramework === '核心素养'
        ? `教学目标不使用三维目标体系，改为按学科核心素养分四条撰写，每条以素养维度名开头（如「文化自信：」），素养维度为：${coreCompetencies}；此要求优先于模板框架中教学目标的四标签写法。`
        : '教学目标按三维目标体系分四条撰写，每条以标签开头：知识目标、技能目标、情感与价值目标、认知目标。'
      const effectiveTopic = textbookName || `${heritage}与${subject}课堂的美育融合`
      const promptText = `学科：${subject}；年级：${audience}（${volume}）；${textbookName ? `课文名：${textbookName}；${integrationPoint ? `融合切入点：${integrationPoint}；` : ''}${standardEntry ? `课标条目：${standardEntry}；` : ''}` : ''}非遗项目：${heritage}；教学主题：${effectiveTopic}。\n\n请依据下面提供的非遗资料${materials.length ? '与剪纸图文素材' : ''}，为以上年级与学科设计一份以该非遗项目为核心的教案，适龄可操作，学期进度与认知水平须贴合所选册别。${goalInstruction}${standardEntry ? '教学目标与教学设计须紧扣上述课标条目。' : ''}${subjectFocus}${textbookName ? '教学设计需围绕所选课文名展开，并自然融入所给的融合切入点。' : ''}${materials.length ? '请合理利用上面列表中的多张图案素材来设计教学环节（观察、比较、拼图式赏析等），教案正文中须嵌入素材图片：主要放在「课堂导入素材」和「教学环节与时间安排」涉及展示素材的环节处，格式严格为 Markdown 图片语法 ![素材标题](图片链接)，链接必须与素材列表中的完全一致、逐字符原样保留；每张图片至多使用一次；与教学无关的素材可不嵌入。' : ''}所有涉及具体针法、纹样、技艺的内容，必须忠于所提供的资料，严禁编造；资料未覆盖的具体史实请提醒教师向当地传承人或可靠资料核实。必须严格按照系统附带的【教案设计模板框架】组织教案，并输出以下全部小标题，标题独立成行、一字不差，不要加序号、不要加粗或使用其他 Markdown 修饰：\n${requiredHeadings.join('、')}。\n另在所有部分之后增加独立小标题「课堂导入素材」，给出一条可直接讲述的非遗背景小故事或视觉特征观察提示（约80字）。${materialsBlock}`
      const currentDocument = heritageDocs[heritage] || ''
      const res = await fetch('/.netlify/functions/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          documentText: currentDocument,
        }),
      })
      if (!res.ok) {
        let detail = ''
        try {
          detail = (await res.json())?.error ?? ''
        } catch {
          // 响应体不是 JSON 时忽略，使用默认提示
        }
        throw new Error(detail ? `生成失败：${detail}` : `网络请求失败（HTTP ${res.status}）`)
      }
      const data = await res.json()
      const text: string = data?.content ?? ''
      if (!text.trim()) {
        throw new Error('后端未返回有效内容')
      }
      setLesson(text.trim())
      toast.success('教案已生成，可以继续编辑与使用。')
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '生成教案时遇到问题，请稍后重试。'
      setError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }

  const copyLesson = async () => {
    try {
      await navigator.clipboard.writeText(lesson)
      setCopied(true)
      toast.success('教案已复制到剪贴板。')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('复制失败，请选中教案文字后手动复制。')
    }
  }

  const generateDraftScript = async () => {
    if (!lesson) return
    setDraftLoading(true)
    setDraftError('')
    setSlides([])
    setPptError('')
    try {
      const apiKey = import.meta.env.VITE_DEEPSEEK_API_KEY as string | undefined
      if (!apiKey) {
        throw new Error('缺少 DeepSeek 配置，请检查 .env.local 中的 VITE_DEEPSEEK_API_KEY 是否已填写并保存，然后重启开发服务器。')
      }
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
              content: '你是一线任课教师，根据下面这份教案、学科、年级，转换成流畅的课堂口语逐字稿；使用【环节名称（时长）】分段，可以补充板书提示、课堂互动话术；只输出老师口述原话，不要书面教案，整体大约900字。生成逐字稿时，语言难度、提问、讲解深度贴合传入年级：低年级语言童趣、短句为主、少复杂术语；高年级可以增加思辨和专业词汇；英语课逐字稿里的英文内容严格匹配该年级课标，禁止超纲单词句型。',
            },
            {
              role: 'user',
              content: `学科：${subject}\n年级：${audience}（${volume}）\n教案全文：\n${lesson}`,
            },
          ],
          max_tokens: 2000,
        }),
      })
      if (!response.ok) {
        const detail = response.status === 401
          ? 'DeepSeek API 鉴权失败，请检查 .env.local 中的 VITE_DEEPSEEK_API_KEY 是否正确并重启开发服务器。'
          : response.status === 429
            ? 'DeepSeek 请求触发限流，请稍等片刻后再试。'
            : `DeepSeek API 请求失败（HTTP ${response.status}），请稍后重试。`
        throw new Error(detail)
      }
      const data = await response.json()
      const text: string = data?.choices?.[0]?.message?.content ?? ''
      if (!text.trim()) {
        throw new Error('模型未返回逐字稿内容，请稍后重试。')
      }
      setDraftScript(text.trim())
      toast.success('逐字稿已生成。')
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '生成逐字稿时遇到问题，请稍后重试。'
      setDraftError(message)
      toast.error(message)
    } finally {
      setDraftLoading(false)
    }
  }

  const copyScript = async () => {
    try {
      await navigator.clipboard.writeText(draftScript)
      setDraftCopied(true)
      toast.success('逐字稿已复制到剪贴板。')
      window.setTimeout(() => setDraftCopied(false), 1800)
    } catch {
      toast.error('复制失败，请选中逐字稿文字后手动复制。')
    }
  }

  const copyPptOutline = async () => {
    if (!slides.length) return
    try {
      await navigator.clipboard.writeText(buildOutlineText(slides))
      setPptCopied(true)
      toast.success('大纲已复制，去 豆包 / Kimi 生成精美课件吧。')
      window.setTimeout(() => setPptCopied(false), 1800)
    } catch {
      toast.error('复制失败，请手动选中大纲文字后复制。')
    }
  }

  const generatePpt = async () => {
    if (!draftScript) return
    setPptLoading(true)
    setPptError('')
    try {
      const apiKey = import.meta.env.VITE_DEEPSEEK_API_KEY as string | undefined
      if (!apiKey) {
        throw new Error('缺少 DeepSeek 配置，请检查 .env.local 中的 VITE_DEEPSEEK_API_KEY 是否已填写并保存，然后重启开发服务器。')
      }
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
              role: 'user',
              content: `你是一位顶级课件设计师。请根据以下【逐字稿】，提取出用于课堂投影展示的 PPT 大纲。\n要求：\n- 绝对不能把原句复制上去！必须高度提炼为短句或关键词。\n- 每一页的要点不能超过 3 条，每一条的字数不能超过 ${MAX_KEYWORD_LENGTH} 个字。\n- 在每一页最后一行加上「【画面提示】：建议配什么图或播放什么视频」（注意：这行仅仅作为提示，不要做成幻灯片的内容）。\n- 每一页之间必须使用三个减号 "---" 分割。\n格式严格如下：\n第X页：[大标题（4-8字）]\n要点：\n[关键词/短句 1]\n\n[关键词/短句 2]\n【画面提示】：[提示内容]\n\n逐字稿内容如下：${draftScript}`,
            },
          ],
          max_tokens: 2000,
        }),
      })
      if (!response.ok) {
        const detail = response.status === 401
          ? 'DeepSeek API 鉴权失败，请检查 .env.local 中的 VITE_DEEPSEEK_API_KEY 是否正确并重启开发服务器。'
          : response.status === 429
            ? 'DeepSeek 请求触发限流，请稍等片刻后再试。'
            : `DeepSeek API 请求失败（HTTP ${response.status}），请稍后重试。`
        throw new Error(detail)
      }
      const data = await response.json()
      const text: string = data?.choices?.[0]?.message?.content ?? ''
      const parsed = parseSlides(text)
      if (!parsed.length) {
        throw new Error('模型未返回有效的 PPT 大纲，请重试。')
      }
      setSlides(parsed)
      toast.success(`已生成 ${parsed.length} 页 PPT 大纲。`)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '生成 PPT 大纲时遇到问题，请稍后重试。'
      setPptError(message)
      toast.error(message)
    } finally {
      setPptLoading(false)
    }
  }

  const fetchGallery = async () => {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      setGalleryError('素材库尚未配置：请在 .env.local 中填写 VITE_SUPABASE_URL 与 VITE_SUPABASE_ANON_KEY，保存后重启开发服务器。')
      return
    }
    setGalleryLoading(true)
    setGalleryError('')
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/jianzhi_data?select=title,image_url,description`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      })
      if (!res.ok) {
        const detail = res.status === 401 || res.status === 403
          ? 'Supabase 鉴权失败：请检查 VITE_SUPABASE_ANON_KEY 是否正确，以及 jianzhi_data 表是否已开启匿名读取（RLS select 策略）。'
          : `Supabase 请求失败（HTTP ${res.status}），请稍后重试。`
        throw new Error(detail)
      }
      const data: GalleryItem[] = await res.json()
      setGalleryItems(Array.isArray(data) ? data : [])
      setGalleryLoaded(true)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '加载素材库时遇到问题，请稍后重试。'
      setGalleryError(message)
      toast.error(message)
    } finally {
      setGalleryLoading(false)
    }
  }

  const handleSubjectChange = (next: string) => {
    setSubject(next)
    setTextbookName('')
    const grades = Array.from(new Set(textbookRows.filter((row) => !row.subject || row.subject === next).map((row) => row.grade).filter((item): item is string => !!item)))
    if (grades.length && !grades.includes(audience)) setAudience(grades[0])
  }

  const blocks = lesson ? splitLesson(lesson) : []
  const subjectOptions = textbookRows.length
    ? Array.from(new Set(textbookRows.map((row) => row.subject).filter((item): item is string => !!item)))
    : [...subjects]
  const gradeOptions = textbookRows.length
    ? Array.from(new Set(textbookRows.filter((row) => !row.subject || row.subject === subject).map((row) => row.grade).filter((item): item is string => !!item)))
    : []
  const textbookOptions = Array.from(new Set(textbookRows
    .filter((row) => (!row.subject || row.subject === subject) && (!row.grade || row.grade === audience) && (!row.volume || row.volume === volume))
    .map((row) => row.textbook_name)
    .filter((item): item is string => !!item)))
  const selectedTextbook = textbookRows.find((row) => row.textbook_name === textbookName && (!row.subject || row.subject === subject) && (!row.grade || row.grade === audience) && (!row.volume || row.volume === volume))
  const intro = blocks.find((block) => block.title === '课堂导入素材')
  const lessonBlocks = blocks.filter((block) => block.title !== '课堂导入素材')

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <header className="hero-nav fixed inset-x-0 top-0 z-30 flex items-center justify-between px-5 py-4 text-white md:px-10">
        <a href="#top" className="flex items-center gap-3" aria-label="返回首页">
          <span className="grid size-9 place-items-center rounded-full border border-white/35"><Feather size={17} /></span>
          <span className="text-sm font-medium tracking-[0.12em]">以美为桥 <span className="text-white/55">/</span> 非遗入课</span>
        </a>
        <a href="#workspace" className="group flex items-center gap-2 border-b border-white/50 pb-1 text-sm transition-colors hover:border-white">
          开始备课 <ArrowUpRight size={15} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </a>
      </header>

      <section id="top" aria-label="非遗文化意象" className="heritage-hero">
        <article className="parallax-scene scene-qiang relative flex min-h-[100svh] items-center justify-center px-6 text-center">
          <div className="scene-shade absolute inset-0" />
          <div className="relative z-10 mx-auto max-w-5xl pt-12 text-white">
            <p className="mb-6 text-[10px] font-medium tracking-[0.42em] text-white/70 sm:text-xs">COUNTY-LEVEL CULTURAL HERITAGE EDUCATION</p>
            <h1 className="font-serif text-[clamp(2.8rem,7.2vw,6.4rem)] font-medium leading-[1.08] tracking-[0.01em]">以美为桥<br className="sm:hidden" />·非遗入课</h1>
            <p className="mx-auto mt-7 max-w-xl text-base tracking-[0.18em] text-white/85 sm:text-lg">民族非遗美育县域活化传承实践</p>
            <a href="#workspace" className="mt-14 inline-flex flex-col items-center gap-3 text-xs tracking-[0.2em] text-white/75 transition hover:text-white">
              <span>向下探索 · 开启备课</span><ArrowDown size={18} className="animate-bob" />
            </a>
          </div>
          <p className="absolute bottom-7 left-6 z-10 text-[10px] tracking-[0.18em] text-white/60 sm:left-10">01 / 03 纹样 · 羌绣意象</p>
        </article>
        <article className="parallax-scene scene-paper relative flex min-h-[88svh] items-center px-8 py-24 md:min-h-[100svh] md:px-[12vw]">
          <div className="scene-shade absolute inset-0" />
          <div className="relative z-10 max-w-lg text-white">
            <p className="mb-5 text-xs tracking-[0.28em] text-white/65">02 / 03 留白 · 纸上生花</p>
            <h2 className="font-serif text-5xl leading-tight sm:text-7xl">一刀一纸，<br />剪出山河。</h2>
            <p className="mt-6 max-w-sm text-sm leading-7 text-white/75">从对称、节奏与虚实之间，读懂民间造物的智慧。</p>
          </div>
        </article>
        <article className="parallax-scene scene-dance relative flex min-h-[88svh] items-end px-8 pb-24 pt-20 md:min-h-[100svh] md:items-center md:px-[58vw] md:pb-20">
          <div className="scene-shade absolute inset-0" />
          <div className="relative z-10 max-w-md text-white">
            <p className="mb-5 text-xs tracking-[0.28em] text-white/65">03 / 03 身体 · 博巴森根意象</p>
            <h2 className="font-serif text-5xl leading-tight sm:text-7xl">让身体，<br />记住节奏。</h2>
            <p className="mt-6 text-sm leading-7 text-white/75">传统不只被观看，也在每一次共同的表达中延续。</p>
          </div>
        </article>
        <p className="bg-foreground/90 px-4 py-2 text-center text-[10px] tracking-wide text-white/65">意象摄影：Europeana、Gabriela Starzec、Pema Gyamtsho / Unsplash</p>
      </section>

      <section id="workspace" className="relative px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 flex flex-col justify-between gap-6 border-b border-border pb-8 md:flex-row md:items-end">
            <div>
              <p className="mb-3 text-xs font-medium tracking-[0.22em] text-primary">备课工作台 · LESSON STUDIO</p>
              <h2 className="font-serif text-4xl leading-tight sm:text-5xl">让文化，走进{subject}课。</h2>
            </div>
            <p className="max-w-sm text-sm leading-7 text-muted-foreground">从一项非遗出发，把地方文化转化为可感知、可表达、可实践的课堂经验。</p>
          </div>

          <div className="grid gap-8 lg:grid-cols-[minmax(300px,0.78fr)_minmax(0,1.45fr)] lg:gap-10">
            <div className="h-fit">
            <form onSubmit={generateLesson} className="rounded-[1.25rem] border border-border bg-card p-6 shadow-[var(--shadow-md)] sm:p-8">
              <div className="mb-8 flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-secondary text-primary"><Feather size={18} /></span>
                <div>
                  <h3 className="font-serif text-2xl">从灵感开始</h3>
                  <p className="mt-1 text-xs text-muted-foreground">为你的下一堂课设定方向</p>
                </div>
              </div>
              <label htmlFor="subject" className="mb-2 block text-sm font-medium">学科</label>
              <select id="subject" value={subject} onChange={(event) => handleSubjectChange(event.target.value)} className="mb-6 h-12 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20">
                {subjectOptions.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <label htmlFor="heritage" className="mb-2 block text-sm font-medium">民族非遗项目</label>
              <select id="heritage" value={heritage} onChange={(event) => setHeritage(event.target.value as (typeof projects)[number])} className="mb-6 h-12 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20">
                {projects.map((project) => <option key={project} value={project}>{project}</option>)}
              </select>
              <label htmlFor="textbook" className="mb-2 block text-sm font-medium">课文名</label>
              <input id="textbook" list="textbook-options" type="text" value={textbookName} onChange={(event) => { const next = event.target.value; setTextbookName(next); if (next && !topic.trim()) setTopic(next) }} placeholder="输入或从下拉选择课文名（可选）" className="mb-2 h-12 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20" />
              <datalist id="textbook-options">
                {textbookOptions.map((item) => <option key={item} value={item} />)}
              </datalist>
              {textbookName && selectedTextbook?.integration_point ? (
                <p className="mb-6 rounded-lg bg-secondary/70 px-3 py-2 text-xs leading-5 text-secondary-foreground">融合切入点：{selectedTextbook.integration_point}</p>
              ) : (
                <p className="mb-6 text-[11px] leading-5 text-muted-foreground">选择课文名后，将显示教材与非遗的融合切入点。</p>
              )}
              <label htmlFor="audience" className="mb-2 block text-sm font-medium">授课对象（年级）</label>
              <select id="audience" value={audience} onChange={(event) => { setAudience(event.target.value); setTextbookName('') }} className="mb-6 h-12 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20">
                {gradeOptions.length
                  ? gradeOptions.map((item) => <option key={item} value={item}>{item}</option>)
                  : gradeLevels.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <label htmlFor="volume" className="mb-2 block text-sm font-medium">册次</label>
              <select id="volume" value={volume} onChange={(event) => { setVolume(event.target.value as '上册' | '下册'); setTextbookName('') }} className="mb-6 h-12 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20">
                <option value="上册">上册</option>
                <option value="下册">下册</option>
              </select>
              <label htmlFor="goal-framework" className="mb-2 block text-sm font-medium">目标框架</label>
              <select id="goal-framework" value={goalFramework} onChange={(event) => setGoalFramework(event.target.value as '三维目标' | '核心素养')} className="mb-8 h-12 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20">
                <option value="三维目标">三维目标</option>
                <option value="核心素养">学科核心素养</option>
              </select>
              <button type="submit" disabled={loading} className="group flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-medium text-primary-foreground shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:cursor-wait disabled:opacity-65">
                {loading ? <><LoaderCircle size={17} className="animate-spin" />正在铺展灵感…</> : <><Sparkles size={16} />一键生成教案<ArrowUpRight size={15} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></>}
              </button>
            </form>

            {/* 素材展示区：生成教案时从 jianzhi_data 匹配的图片素材 */}
            {matchedMaterials.length > 0 && (
              <aside aria-label="匹配的非遗素材" className="mt-6 h-fit rounded-[1.25rem] border border-border bg-card p-6 shadow-[var(--shadow-md)] sm:p-8">
                <div className="mb-5 flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-secondary text-primary"><Clipboard size={18} /></span>
                  <div>
                    <h3 className="font-serif text-xl">本课匹配素材</h3>
                    <p className="mt-1 text-xs text-muted-foreground">共 {matchedMaterials.length} 条，已同步嵌入教案</p>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {matchedMaterials.map((item) => (
                    <figure key={`${item.title}-${item.image_url}`} className="overflow-hidden rounded-lg border border-border bg-background">
                      <img src={item.image_url} alt={item.title ?? '非遗素材'} loading="lazy" className="h-36 w-full object-cover" />
                      <figcaption className="px-3 py-2">
                        <p className="truncate text-sm font-medium">{item.title ?? '未命名素材'}</p>
                        {item.description ? <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.description}</p> : null}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </aside>
            )}
            </div>

            <div>
              <div role="tablist" aria-label="备课结果切换" className="mb-5 flex flex-wrap gap-2 border-b border-border pb-5">
                {([['lesson', '教案'], ['script', '课堂逐字稿'], ['ppt', '课堂 PPT'], ['gallery', '非遗素材库']] as const).map(([key, label]) => (
                  <button key={key} role="tab" type="button" aria-selected={resultTab === key} onClick={() => { setResultTab(key); if (key === 'gallery' && !galleryLoaded && !galleryLoading) fetchGallery() }} className={`rounded-full border px-5 py-2 text-sm transition ${resultTab === key ? 'border-primary bg-secondary font-medium text-primary' : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-primary'}`}>
                    {label}
                  </button>
                ))}
              </div>

              {resultTab === 'lesson' && (
              <div aria-live="polite" className="min-h-[520px] rounded-[1.25rem] border border-border bg-card/70 p-6 shadow-[var(--shadow-sm)] sm:p-9">
              {loading ? (
                <div className="flex min-h-[450px] flex-col items-center justify-center text-center">
                  <span className="mb-6 grid size-16 place-items-center rounded-full bg-secondary text-primary"><LoaderCircle size={28} className="animate-spin" /></span>
                  <h3 className="font-serif text-2xl">正在为课堂编织灵感</h3>
                  <p className="mt-2 text-sm text-muted-foreground">结合「{heritage}」与「{audience}」的学习经验，整理教学思路…</p>
                  <div className="mt-9 w-full max-w-md space-y-3" aria-hidden="true"><div className="h-3 animate-pulse rounded-full bg-muted" /><div className="h-3 w-5/6 animate-pulse rounded-full bg-muted" /><div className="h-3 w-2/3 animate-pulse rounded-full bg-muted" /></div>
                </div>
              ) : error ? (
                <div className="flex min-h-[450px] flex-col items-center justify-center text-center">
                  <span className="font-serif text-4xl text-primary">再试一次</span>
                  <p className="mt-4 max-w-md text-sm leading-7 text-muted-foreground">{error}</p>
                  <p className="mt-3 max-w-md text-xs leading-6 text-muted-foreground">如果提示缺少配置或鉴权失败，请先在 .env 中填写 DEEPSEEK_API_KEY（本地），或在 Netlify 后台设置环境变量（线上），保存后重启开发服务器再生成。</p>
                </div>
              ) : lesson ? (
                <div className="animate-fade-in">
                  <div className="mb-7 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
                    <div>
                      <p className="mb-2 text-[11px] tracking-[0.18em] text-primary">AI 教案草稿 · {heritage}</p>
                      <h3 className="font-serif text-3xl">{topic || textbookName || `${heritage}美育课`}</h3>
                      <p className="mt-2 text-xs text-muted-foreground">{audience} · 建议课时：40 分钟</p>
                    </div>
                    <button onClick={copyLesson} type="button" className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm transition hover:border-primary hover:text-primary active:scale-[0.98]">
                      {copied ? <Check size={15} /> : <Clipboard size={15} />}{copied ? '已复制' : '一键复制教案'}
                    </button>
                  </div>
                  <div className="space-y-6">
                    {lessonBlocks.length ? lessonBlocks.map((block) => <section key={block.title} className="border-l-2 border-accent pl-4 sm:pl-5">
                      <h4 className="mb-2 font-serif text-xl text-primary">{block.title}</h4>
                      <p className="whitespace-pre-wrap text-sm leading-7 text-foreground/85">{renderRichText(block.body)}</p>
                    </section>) : <p className="whitespace-pre-wrap text-sm leading-7">{lesson}</p>}
                  </div>
                  {intro && <aside className="mt-9 rounded-xl border border-accent/70 bg-secondary/65 p-5 sm:p-6">
                    <div className="mb-3 flex items-center gap-2 text-primary"><Sparkles size={16} /><h4 className="font-medium">AI 助教推荐：课堂导入素材</h4></div>
                    <p className="whitespace-pre-wrap text-sm leading-7 text-secondary-foreground">{renderRichText(intro.body)}</p>
                    <p className="mt-3 text-[11px] leading-5 text-muted-foreground">涉及地方口述传统或具体寓意时，建议课前向当地传承人及可靠资料核实。</p>
                  </aside>}
                  {!intro && <aside className="mt-9 rounded-xl border border-accent/70 bg-secondary/65 p-5 sm:p-6">
                    <div className="mb-3 flex items-center gap-2 text-primary"><Sparkles size={16} /><h4 className="font-medium">AI 助教推荐：课堂导入素材</h4></div>
                    <p className="text-sm leading-7 text-secondary-foreground">请从{heritage}的代表性纹样、材料或动作入手，引导学生先观察形状、节奏与色彩，再提出“这些视觉语言可能讲述了怎样的生活经验？”作为讨论问题。具体寓意可结合本地资料补充。</p>
                  </aside>}
                  <p className="mt-6 text-[11px] text-muted-foreground">生成式 AI 草稿 · 请依据本班学情与当地非遗资料进行审阅和调整。</p>
                </div>
              ) : (
                <div className="flex min-h-[450px] flex-col justify-center px-2 sm:px-7">
                  <p className="mb-5 text-xs tracking-[0.2em] text-primary">让传统，在课堂里发生</p>
                  {subject === '语文' ? (
                    <>
                      <h3 className="max-w-lg font-serif text-4xl leading-[1.2] sm:text-5xl">每一个纹样，<br />都是一篇无声的文章。</h3>
                      <p className="mt-6 max-w-xl text-sm leading-8 text-muted-foreground">非遗不只是被观看的珍藏，更是学习语言、涵养文化、锤炼思维的鲜活文本。选择一个项目与一篇课文，让 AI 助教陪你把文化资源转化为有语文味的课堂。</p>
                      <div className="mt-10 flex flex-wrap gap-2">{['文化自信', '语言运用', '思维能力', '审美创造'].map((item) => <span key={item} className="rounded-full border border-border bg-background px-4 py-2 text-xs text-secondary-foreground">{item}</span>)}</div>
                    </>
                  ) : (
                    <>
                      <h3 className="max-w-lg font-serif text-4xl leading-[1.2] sm:text-5xl">每一种手艺，<br />都是一堂美育课。</h3>
                      <p className="mt-6 max-w-xl text-sm leading-8 text-muted-foreground">非遗不只是被观看的珍藏，更是理解生活、观察形式、表达自我的入口。选择一个项目与一个主题，让 AI 助教陪你把文化资源转化为有温度、有实践的艺术课堂。</p>
                      <div className="mt-10 flex flex-wrap gap-2">{['审美感知', '艺术表现', '创意实践', '文化理解'].map((item) => <span key={item} className="rounded-full border border-border bg-background px-4 py-2 text-xs text-secondary-foreground">{item}</span>)}</div>
                    </>
                  )}
                  <p className="mt-10 text-xs text-muted-foreground">生成教案后，你可以一键复制全文，并获得一条可用于课堂导入的素材建议。</p>
                </div>
              )}
              </div>
              )}

              {resultTab === 'script' && (
              <div aria-live="polite" className="min-h-[520px] rounded-[1.25rem] border border-border bg-card/70 p-6 shadow-[var(--shadow-sm)] sm:p-9">
              {draftLoading ? (
                <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
                  <span className="mb-5 grid size-14 place-items-center rounded-full bg-secondary text-primary"><LoaderCircle size={24} className="animate-spin" /></span>
                  <h3 className="font-serif text-xl">正在打磨课堂逐字稿</h3>
                  <p className="mt-2 text-sm text-muted-foreground">把教学设计转化为可以直接讲述的话术…</p>
                </div>
              ) : draftError ? (
                <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
                  <span className="font-serif text-2xl text-primary">逐字稿生成失败</span>
                  <p className="mt-4 max-w-md text-sm leading-7 text-muted-foreground">{draftError}</p>
                </div>
              ) : draftScript ? (
                <div className="animate-fade-in">
                  <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
                    <div>
                      <p className="mb-2 text-[11px] tracking-[0.18em] text-primary">课堂逐字稿 · {heritage}</p>
                      <h3 className="font-serif text-2xl">{topic || textbookName || `${heritage}美育课`} · 讲稿</h3>
                      <p className="mt-2 text-xs text-muted-foreground">依据当前教案生成 · 可直接照读</p>
                    </div>
                    <button onClick={copyScript} type="button" className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm transition hover:border-primary hover:text-primary active:scale-[0.98]">
                      {draftCopied ? <Check size={15} /> : <Clipboard size={15} />}{draftCopied ? '已复制' : '一键复制逐字稿'}
                    </button>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-7 text-foreground/85">{renderWithBold(draftScript)}</p>
                  <p className="mt-6 text-[11px] text-muted-foreground">生成式 AI 逐字稿 · 请结合本班学情与课堂实际灵活调整。</p>
                </div>
              ) : (
                <div className="flex min-h-[260px] flex-col items-start justify-center gap-4 sm:px-4">
                  <p className="text-xs tracking-[0.2em] text-primary">第二步 · 从教案到课堂</p>
                  <h3 className="font-serif text-2xl">生成课堂逐字稿</h3>
                  <p className="max-w-xl text-sm leading-7 text-muted-foreground">{lesson ? '教案已就绪。点击下方按钮，让 AI 把教学设计转化为口语化的课堂讲稿。' : '请先在「教案」标签页生成教案。逐字稿将依据教案内容撰写，保证课堂节奏一致。'}</p>
                  <button onClick={generateDraftScript} type="button" disabled={!lesson} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary/40 bg-secondary px-5 py-2.5 text-sm font-medium text-primary transition hover:border-primary hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50">
                    <Sparkles size={15} />生成逐字稿
                  </button>
                  <p className="text-[11px] text-muted-foreground">逐字稿将依据当前教案由 DeepSeek 生成。</p>
                </div>
              )}
              </div>
              )}

              {resultTab === 'ppt' && (
              <div aria-live="polite" className="min-h-[520px] rounded-[1.25rem] border border-border bg-card/70 p-6 shadow-[var(--shadow-sm)] sm:p-9">
                {pptLoading ? (
                  <div className="flex min-h-[450px] flex-col items-center justify-center text-center">
                    <span className="mb-6 grid size-16 place-items-center rounded-full bg-secondary text-primary"><LoaderCircle size={28} className="animate-spin" /></span>
                    <h3 className="font-serif text-2xl">正在提炼课件大纲</h3>
                    <p className="mt-2 text-sm text-muted-foreground">把逐字稿高度提炼为关键词、短句与画面提示…</p>
                  </div>
                ) : pptError ? (
                  <div className="flex min-h-[450px] flex-col items-center justify-center text-center">
                    <span className="font-serif text-4xl text-primary">再试一次</span>
                    <p className="mt-4 max-w-md text-sm leading-7 text-muted-foreground">{pptError}</p>
                  </div>
                ) : slides.length ? (
                  <div className="animate-fade-in">
                    <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
                      <div>
                        <p className="mb-2 text-[11px] tracking-[0.18em] text-primary">AI PPT 大纲 · {heritage}</p>
                        <h3 className="font-serif text-3xl">{topic || textbookName || `${heritage}美育课`}</h3>
                        <p className="mt-2 text-xs text-muted-foreground">共 {slides.length} 页 · 依据当前逐字稿生成</p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <button onClick={copyPptOutline} type="button" className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 active:scale-[0.98]">
                          {pptCopied ? <Check size={15} /> : <Clipboard size={15} />}{pptCopied ? '已复制' : '复制大纲去生成精美 PPT'}
                        </button>
                        <p className="text-[11px] leading-5 text-muted-foreground">💡 提示：复制上述大纲后，可打开 WPS AI 或 豆包网页版，使用“一键生成 PPT”功能，即可获得带图片和排版的高级课件。</p>
                      </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {slides.map((slide, index) => (
                        <figure key={`${index}-${slide.title}`} className="flex aspect-video gap-3 overflow-hidden rounded-xl border border-border bg-background p-3 shadow-[var(--shadow-sm)]">
                          <div className="flex min-w-0 flex-1 flex-col gap-2">
                            <div className="flex items-center gap-2">
                              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-secondary text-[11px] font-semibold text-primary">{index + 1}</span>
                              <h4 className="truncate font-serif text-base leading-tight text-foreground">{slide.title}</h4>
                            </div>
                            <ul className="flex-1 space-y-1.5 overflow-hidden">
                              {slide.points.map((point, pointIndex) => (
                                <li key={`${pointIndex}-${point}`} className="flex gap-1.5 text-xs leading-5 text-foreground/85">
                                  <span className="shrink-0 text-primary">·</span>
                                  <span className="truncate">{point}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div className="flex w-[38%] shrink-0 flex-col rounded-lg bg-muted/70 p-2.5">
                            <span className="mb-1 text-[9px] font-semibold tracking-[0.12em] text-muted-foreground">画面提示 · 供老师参考，不投屏</span>
                            <p className="flex-1 overflow-hidden text-[10px] leading-4 text-muted-foreground">{slide.visual || '（可配一张相关图片或短视频）'}</p>
                          </div>
                        </figure>
                      ))}
                    </div>
                    <p className="mt-6 text-[11px] text-muted-foreground">大纲由 DeepSeek 依据当前逐字稿生成 · 卡片右侧画面提示仅供备课参考，不会出现在幻灯片中。</p>
                  </div>
                ) : (
                  <div className="flex min-h-[450px] flex-col items-start justify-center gap-4 sm:px-4">
                    <p className="text-xs tracking-[0.2em] text-primary">第三步 · 从逐字稿到课件</p>
                    <h3 className="font-serif text-2xl">生成课堂 PPT 大纲</h3>
                    <p className="max-w-xl text-sm leading-7 text-muted-foreground">{draftScript ? '逐字稿已就绪。AI 将从中提炼关键词与画面提示，生成精简大纲，复制后即可在 WPS AI / Kimi 一键生成精美课件。' : '请先在「课堂逐字稿」标签页生成逐字稿，PPT 大纲将依据逐字稿内容自动编排。'}</p>
                    <button onClick={generatePpt} type="button" disabled={!draftScript} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary/40 bg-secondary px-5 py-2.5 text-sm font-medium text-primary transition hover:border-primary hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50">
                      <Sparkles size={15} />生成 PPT 大纲
                    </button>
                    <p className="text-[11px] text-muted-foreground">大纲将依据当前逐字稿由 DeepSeek 生成，复制后可在豆包PPT等工具一键生成课件。</p>
                  </div>
                )}
              </div>
              )}

              {resultTab === 'gallery' && (
              <div aria-live="polite" className="min-h-[520px] rounded-[1.25rem] border border-border bg-card/70 p-6 shadow-[var(--shadow-sm)] sm:p-9">
                {galleryLoading ? (
                  <div className="flex min-h-[450px] flex-col items-center justify-center text-center">
                    <span className="mb-6 grid size-16 place-items-center rounded-full bg-secondary text-primary"><LoaderCircle size={28} className="animate-spin" /></span>
                    <h3 className="font-serif text-2xl">正在打开素材库</h3>
                    <p className="mt-2 text-sm text-muted-foreground">从云端加载民族非遗素材…</p>
                  </div>
                ) : galleryError ? (
                  <div className="flex min-h-[450px] flex-col items-center justify-center text-center">
                    <span className="font-serif text-4xl text-primary">素材库暂不可用</span>
                    <p className="mt-4 max-w-md text-sm leading-7 text-muted-foreground">{galleryError}</p>
                    <button onClick={fetchGallery} type="button" className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-lg border border-primary/40 bg-secondary px-5 text-sm font-medium text-primary transition hover:border-primary hover:bg-accent">
                      重新加载
                    </button>
                  </div>
                ) : galleryItems.length ? (
                  <div className="animate-fade-in">
                    <div className="mb-5 border-b border-border pb-5">
                      <p className="mb-2 text-[11px] tracking-[0.18em] text-primary">非遗素材库 · GALLERY</p>
                      <h3 className="font-serif text-3xl">剪枝拾遗 · 视觉素材</h3>
                      <p className="mt-2 text-xs text-muted-foreground">共 {galleryItems.length} 件素材 · 来自 Supabase 云端素材库</p>
                    </div>
                    {/* 固定高度的滚动框：一行 3 张、约两行高，超出部分上下滚动 */}
                    <div className="h-[520px] overflow-y-auto pr-1">
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {galleryItems.map((item, index) => (
                          <figure key={`${index}-${item.title ?? ''}`} className="group overflow-hidden rounded-lg border border-border bg-background shadow-[var(--shadow-sm)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
                            <div className="h-28 overflow-hidden bg-muted">
                              {item.image_url
                                ? <img src={item.image_url} alt={item.title || '非遗素材'} loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                                : <div className="grid size-full place-items-center text-xs text-muted-foreground">暂无图片</div>}
                            </div>
                            <figcaption className="p-3">
                              <h4 className="truncate text-sm font-medium text-foreground">{item.title || '未命名素材'}</h4>
                              <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.description || '暂无描述。'}</p>
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex min-h-[450px] flex-col items-start justify-center gap-4 sm:px-4">
                    <p className="text-xs tracking-[0.2em] text-primary">素材 · 备课的另一半灵感</p>
                    <h3 className="font-serif text-2xl">素材库还没有内容</h3>
                    <p className="max-w-xl text-sm leading-7 text-muted-foreground">云端 jianzhi_data 表当前没有可展示的素材。向表中添加 title、image_url、description 数据后，刷新本页即可看到网格卡片。</p>
                  </div>
                )}
              </div>
              )}
            </div>
          </div>
        </div>
      </section>
      <footer className="border-t border-border px-6 py-7 text-center text-xs text-muted-foreground">以美为桥 · 非遗入课 <span className="mx-2">—</span> 让地方文化成为课堂的灵感源泉</footer>
    </main>
  )
}
