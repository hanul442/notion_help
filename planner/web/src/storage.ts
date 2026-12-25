// 저장소를 못 쓰는 곳(사생활 보호 모드, 미리보기 틀)에서도 화면이 멈추지 않게 감싸요.
export const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
  remove(k: string) {
    try {
      localStorage.removeItem(k);
    } catch {}
  },
};
