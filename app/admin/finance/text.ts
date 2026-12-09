// 글을 문장으로 나눔: 마침표 뒤 공백에서 자르되 괄호 안 마침표에서는 자르지 않음(툴팁 불렛)
export const sentences = (s: string) => s.split(/(?<=\.)\s+(?![^()]*\))/)
// 인스타 URL에서 아이디(쿼리, 끝 슬래시 뺀 마지막 조각)
export const igHandle = (u: string) => u.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() ?? ''
