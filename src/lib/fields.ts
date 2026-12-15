// 첫 규칙 만들기의 분야 팩 (계획서 v2 N3): 전문가 수준을 코드로 담는 곳.
// 사람의 한 문장에 든 낱말과 폴더 사실로 분야를 고르고, 카드의 추천 답과 AI에게 줄 전문가 참고를 정한다. AI를 쓰지 않는다.
import type { Facts } from "./types";

export const OUTPUTS = ["글·문서", "표(엑셀)", "발표 자료", "메일·메시지", "그림·사진", "코드"] as const;
export const DONTS = ["원본 파일 지우기·덮어쓰기", "밖으로 보내기(메일·게시)", "숫자·금액 마음대로 바꾸기", "개인정보를 다른 곳에 적기", "시키지 않은 파일 건드리기"] as const;
export const CHECKS = ["분량·형식이 맞는지", "숫자·합계가 맞는지", "빠진 항목이 없는지", "맞춤법·말투", "날짜·이름 같은 사실", "테스트·실행 확인", "내가 직접 보고 확정"] as const;
export const AUTONOMY = ["알아서 하고 끝에 알려 주기", "중요한 단계마다 물어보기", "시작 전에 계획부터 보여 주기"] as const;

export type FieldId = "office" | "docs" | "marketing" | "study" | "service" | "people" | "dev" | "general";

interface Field {
  label: string;
  words: RegExp;
  outputs: string[];
  donts: string[];
  checks: string[];
  /** AI에게 주는 이 분야 전문가가 챙기는 것 */
  hint: string;
}

const ORIGINAL = DONTS[0];

export const FIELDS: Record<FieldId, Field> = {
  office: {
    label: "사무·정산",
    words: /정산|회계|세금|부가세|견적|거래처|매출|매입|급여|경비|영수증|재고|발주|송장|청구|장부|결산|예산/,
    outputs: ["표(엑셀)"],
    donts: [ORIGINAL, "숫자·금액 마음대로 바꾸기", "개인정보를 다른 곳에 적기"],
    checks: ["숫자·합계가 맞는지", "빠진 항목이 없는지", "날짜·이름 같은 사실"],
    hint: "원본 자료는 그대로 두고 사본에서 작업한다. 합계·건수를 원본과 대조한다. 금액 단위(원/천원)와 부가세 포함 여부를 밝힌다. 날짜 기준(발행일/입금일)을 하나로 맞춘다. 계산 근거를 남긴다. 거래처·개인 정보는 필요한 곳에만 쓴다.",
  },
  docs: {
    label: "문서 작성",
    words: /보고서|기획|문서|회의록|제안서|공문|공지|계약서|매뉴얼|보도자료|번역|요약|안내문|가정통신문|기안|품의/,
    outputs: ["글·문서"],
    donts: [ORIGINAL, "밖으로 보내기(메일·게시)"],
    checks: ["분량·형식이 맞는지", "맞춤법·말투", "날짜·이름 같은 사실"],
    hint: "첫 문단에 목적과 결론을 쓴다. 읽는 사람(상사·고객·외부)에 맞는 말투를 쓴다. 용어와 표기(숫자·날짜·단위)를 통일한다. 수치와 고유명사는 근거 자료와 대조한다. 정해진 양식·분량을 지킨다. 고친 곳을 알 수 있게 한다.",
  },
  marketing: {
    label: "마케팅·홍보",
    words: /마케팅|광고|인스타|sns|SNS|블로그|홍보|상세\s?페이지|카피|유튜브|콘텐츠|뉴스레터|캠페인|브랜드/,
    outputs: ["글·문서", "그림·사진"],
    donts: [ORIGINAL, "밖으로 보내기(메일·게시)"],
    checks: ["맞춤법·말투", "날짜·이름 같은 사실", "내가 직접 보고 확정"],
    hint: "브랜드 말투를 한결같이 쓴다. 과장·허위 표현과 표시광고 규정(최고·유일·효과 단정 등)을 피한다. 저작권이 불분명한 이미지·글은 쓰지 않는다. 가격·기간·조건은 원본과 대조한다. 채널별 글자 수와 형식을 지킨다. 게시는 사람이 확인한 뒤에만 한다.",
  },
  study: {
    label: "공부·연구",
    words: /논문|과제|연구|레포트|리포트|수업|시험|강의|학습|공부|졸업|발표\s?준비|실험/,
    outputs: ["글·문서"],
    donts: [ORIGINAL],
    checks: ["분량·형식이 맞는지", "날짜·이름 같은 사실", "빠진 항목이 없는지"],
    hint: "인용과 내 글을 구분하고 출처를 정해진 형식으로 단다. 없는 출처를 만들지 않는다. 수치·인용은 원문과 대조한다. 제출 양식(분량·서식·마감)을 지킨다. 과제 규정상 AI 도움을 밝혀야 하면 그렇게 한다.",
  },
  service: {
    label: "고객 응대·민원",
    words: /민원|고객|응대|문의|클레임|컴플레인|상담|답장|회신|불만|cs\b|CS\b|환불|교환/,
    outputs: ["메일·메시지"],
    donts: [ORIGINAL, "밖으로 보내기(메일·게시)", "개인정보를 다른 곳에 적기"],
    checks: ["빠진 항목이 없는지", "날짜·이름 같은 사실", "내가 직접 보고 확정"],
    hint: "요청·질문을 하나도 빠짐없이 답한다. 규정·약관 등 근거가 있는 것만 약속하고, 처리 기한이나 보상은 확인 없이 약속하지 않는다. 사과와 공감은 하되 책임을 단정하지 않는다. 다른 사람(이웃·상대방)에게 민원인이 누구인지 알리지 않는다. 개인정보는 그 건에만 쓴다. 정중한 말투와 기관의 정해진 형식(인사·맺음말)을 지킨다.",
  },
  people: {
    label: "인사·채용",
    words: /채용|면접|이력서|지원자|인사|평가|근태|급여\s?명세|교육\s?계획|온보딩|퇴사|입사/,
    outputs: ["글·문서", "표(엑셀)"],
    donts: [ORIGINAL, "밖으로 보내기(메일·게시)", "개인정보를 다른 곳에 적기"],
    checks: ["빠진 항목이 없는지", "날짜·이름 같은 사실", "내가 직접 보고 확정"],
    hint: "지원자·직원의 개인정보는 필요한 곳에만 쓰고 다른 문서로 옮기지 않는다. 나이·성별·출신 등 차별 소지가 있는 기준을 쓰지 않는다. 평가는 정해진 기준과 근거(사실)로만 쓴다. 근로 조건·급여는 원본 자료와 대조한다. 결과 통보는 사람이 확인한 뒤에만 한다.",
  },
  dev: {
    label: "개발",
    words: /코드|개발|프로그램|앱|웹\s?사이트|서버|api|API|버그|스크립트|배포/,
    outputs: ["코드"],
    donts: [ORIGINAL, "시키지 않은 파일 건드리기"],
    checks: ["테스트·실행 확인", "빠진 항목이 없는지"],
    hint: "고치기 전에 기존 코드를 먼저 읽는다. 작은 단위로 바꾸고 바꿀 때마다 테스트나 실행으로 확인한다. 비밀 정보(키·비밀번호)는 코드와 기록에 남기지 않는다. 요청과 무관한 파일은 고치지 않는다.",
  },
  general: {
    label: "일반 업무",
    words: /$^/,
    outputs: ["글·문서"],
    donts: [ORIGINAL, "밖으로 보내기(메일·게시)"],
    checks: ["빠진 항목이 없는지", "내가 직접 보고 확정"],
    hint: "원본은 그대로 둔다. 다 됐는지 확인할 기준을 밝힌다. 모르는 것은 짐작이라고 밝히고 묻는다.",
  },
};


const FACT_OUTPUT: Record<string, string> = { 표: "표(엑셀)", 문서: "글·문서", PDF: "글·문서", 글: "글·문서", "발표 자료": "발표 자료", 이미지: "그림·사진", 코드: "코드" };

/** 한 문장의 낱말로 분야를 고른다. 맞는 팩이 없으면 "일반" — AI가 하는 일을 보고 분야를 스스로 정한다.
 *  파일 종류로는 분야를 짐작하지 않는다 (엑셀이 있다고 정산 일은 아니다). 예외: 파일 절반 이상이 코드인 폴더. */
export function detectField(sentence: string, facts: Facts | null): FieldId {
  for (const id of ["service", "people", "office", "marketing", "study", "dev", "docs"] as FieldId[]) if (FIELDS[id].words.test(sentence)) return id;
  const code = facts?.kinds.find((k) => k.kind === "코드")?.count ?? 0;
  return facts && facts.total > 0 && code * 2 >= facts.total ? "dev" : "general";
}

export interface Picks {
  outputs: string[];
  donts: string[];
  checks: string[];
  autonomy: string;
}

/** 분야와 폴더 사실로 정한 추천 답 (사람이 안 건드리면 이대로 간다) */
export function defaultPicks(field: FieldId, facts: Facts | null): Picks {
  const f = FIELDS[field];
  const outputs = [...f.outputs];
  // 폴더 파일의 20% 이상을 차지하는 종류만 결과물 모양에 더한다 (최대 3가지)
  const min = Math.max(3, (facts?.total ?? 0) * 0.2);
  for (const k of facts?.kinds ?? []) {
    const o = FACT_OUTPUT[k.kind];
    if (o && k.count >= min && !outputs.includes(o) && outputs.length < 3) outputs.push(o);
  }
  return { outputs, donts: [...f.donts], checks: [...f.checks], autonomy: AUTONOMY[0] };
}

/** 화면에 보여 줄 폴더 사실 한 줄 (해석 없이) */
export function factsLine(f: Facts | null): string {
  if (!f) return "";
  if (f.total === 0) return "빈 폴더예요.";
  const kinds = f.kinds.filter((k) => k.kind !== "기타").slice(0, 4).map((k) => `${k.kind} ${k.count}개`);
  return `파일 ${f.total.toLocaleString("ko-KR")}개${f.truncated ? " 이상" : ""}${kinds.length ? ` — ${kinds.join(", ")}` : ""}`;
}
