export function canSpeak() {
  return typeof window !== "undefined" &&
    typeof window.speechSynthesis?.cancel === "function" &&
    typeof window.speechSynthesis?.speak === "function" &&
    typeof window.SpeechSynthesisUtterance === "function";
}

// Return a text preview only when the word can't be spoken.
export function promptWord(word) {
  if (!canSpeak()) return word;
  window.speechSynthesis.cancel();
  const utterance = new window.SpeechSynthesisUtterance(word);
  utterance.rate = 0.85;
  window.speechSynthesis.speak(utterance);
  return null;
}
