let _isAnimating = false;

export function setLoginAnimating(v: boolean) {
  _isAnimating = v;
}

export function isLoginAnimating(): boolean {
  return _isAnimating;
}
