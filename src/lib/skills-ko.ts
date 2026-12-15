// 공식 모음(anthropics/skills) 스킬의 한국어 설명 — 미리 번역해 둔 정적 데이터예요 (실행 중 AI를 부르지 않아요).
// fp: 원문 설명을 소문자·영숫자만 남겨 앞 40자를 딴 지문. 원문이 바뀌어 지문이 다르면 한국어 대신 원문을 보여 줘요.

export interface SkillKo { name: string; desc: string; fp: string }

export const SKILLS_KO: Record<string, SkillKo> = {
  "academy-guide": { name: "안내 도우미", desc: "Claude 사용법을 묻는 질문에 맞는 강의·튜토리얼·활용 사례를 Claude 아카데미에서 찾아 추천해요.", fp: "stopandcheckthisskillbeforefinishinganyr" },
  "algorithmic-art": { name: "알고리즘 아트", desc: "코드로 그리는 생성 미술(흐름 필드, 입자 효과 등)을 p5.js로 만들어요. 값을 바꿔 가며 작품을 탐색할 수 있어요.", fp: "creatingalgorithmicartusingp5jswithseede" },
  "brand-guidelines": { name: "브랜드 가이드라인", desc: "Anthropic의 공식 색과 글꼴을 문서나 결과물에 입혀 줘요.", fp: "appliesanthropicsofficialbrandcolorsandt" },
  "canvas-design": { name: "캔버스 디자인", desc: "포스터나 그림 같은 정적인 디자인을 PNG·PDF 파일로 만들어 줘요.", fp: "createbeautifulvisualartinpngandpdfdocum" },
  "claude-api": { name: "Claude API 안내", desc: "Claude API·SDK를 쓰는 개발을 도와요. 모델 이름, 요금, 스트리밍, 도구 쓰기, 캐싱 같은 내용을 정확히 알려 줘요.", fp: "referencefortheclaudeapianthropicsdkmode" },
  "discernment-nudge": { name: "꼼꼼히 따져 보기", desc: "조언이나 초안을 낸 뒤, 사실과 가정을 스스로 확인해 볼 수 있게 짧은 되묻기 질문을 덧붙여요.", fp: "afteryougiveasubstantiveanswerordrafttha" },
  "doc-coauthoring": { name: "문서 함께 쓰기", desc: "제안서·기획서·명세서 같은 글을 맥락 전달, 다듬기, 읽는 사람 점검의 순서로 같이 써요.", fp: "guideusersthroughastructuredworkflowforc" },
  "docx": { name: "워드 문서", desc: "워드(.docx) 문서를 만들고, 읽고, 고쳐요. 목차·쪽 번호·변경 추적·댓글도 다뤄요.", fp: "usethisskillwhenevertheuserwantstocreate" },
  "frontend-design": { name: "화면 디자인", desc: "새 화면을 만들거나 고칠 때 틀에 박히지 않은 개성 있는 모양, 글꼴, 방향을 잡아 줘요.", fp: "guidancefordistinctiveintentionalvisuald" },
  "internal-comms": { name: "사내 소식 쓰기", desc: "현황 보고, 경영진 공유, 사보, 자주 묻는 질문, 장애 보고처럼 회사 안에서 쓰는 글을 회사 형식에 맞춰 써요.", fp: "asetofresourcestohelpmewriteallkindsofin" },
  "mcp-builder": { name: "MCP 서버 만들기", desc: "AI가 외부 서비스를 쓸 수 있게 해 주는 MCP 서버를 잘 설계해서 만드는 방법을 안내해요.", fp: "guideforcreatinghighqualitymcpmodelconte" },
  "pdf": { name: "PDF 다루기", desc: "PDF에서 글과 표를 뽑고, 합치고, 나누고, 돌리고, 워터마크를 넣고, 양식을 채우고, 스캔본은 글자로 바꿔요.", fp: "usethisskillwhenevertheuserwantstodoanyt" },
  "pptx": { name: "파워포인트", desc: "발표 자료(.pptx)를 만들고, 읽고, 고치고, 합치고 나눠요. 서식 틀과 발표자 메모도 다뤄요.", fp: "usethisskillanytimeapptxorpotxfileisinvo" },
  "skill-creator": { name: "스킬 만들기", desc: "새 스킬을 만들거나 고치고, 잘 동작하는지 시험하고, 설명을 다듬어요.", fp: "createnewskillsmodifyandimproveexistings" },
  "slack-gif-creator": { name: "슬랙 움직이는 그림", desc: "슬랙에 올릴 크기와 조건에 맞는 움직이는 GIF를 만들어요.", fp: "knowledgeandutilitiesforcreatinganimated" },
  "theme-factory": { name: "테마 입히기", desc: "슬라이드·문서·웹 페이지 같은 결과물에 미리 만든 10가지 색·글꼴 테마를 입히거나 새 테마를 만들어요.", fp: "toolkitforstylingartifactswithathemethes" },
  "web-artifacts-builder": { name: "웹 결과물 만들기", desc: "상태 관리나 여러 화면이 필요한 복잡한 claude.ai용 웹 결과물을 React·Tailwind로 만들어요.", fp: "suiteoftoolsforcreatingelaboratemulticom" },
  "webapp-testing": { name: "웹 앱 시험", desc: "내 컴퓨터에서 도는 웹 앱을 Playwright로 열어 동작을 확인하고, 화면을 캡처하고, 오류 기록을 봐요.", fp: "toolkitforinteractingwithandtestinglocal" },
  "xlsx": { name: "엑셀 표", desc: "엑셀·CSV 표 파일을 만들고, 열고, 고치고, 어지러운 표를 정리해요. 수식과 차트도 다뤄요.", fp: "usethisskillanytimeaspreadsheetfileisthe" },
};

const norm = (s: string) => s.toLowerCase().replace(/[^0-9a-z]/g, "").slice(0, 40);

/** 공식 출처 스킬의 한국어 설명. 원문이 바뀌었거나 목록에 없으면 null (그때는 원문을 그대로 보여 준다). */
export function skillKo(official: boolean, name: string, original: string): SkillKo | null {
  if (!official) return null;
  const k = SKILLS_KO[name];
  return k && norm(original) === k.fp ? k : null;
}
