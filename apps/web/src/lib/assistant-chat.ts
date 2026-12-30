import { api } from './api';

export const chatCopy = {
  uz: {
    writing: 'AI izoh tayyorlayapti…', cancel: 'To‘xtatish', stopped: 'Izoh to‘xtatildi.',
    offline: 'AI izohini olib bo‘lmadi. Birozdan keyin yana urinib ko‘ring.', label: 'AI izohi',
    info: 'Mahalliy AI savolingiz, so‘nggi suhbat va hisobotdan qisqa ma’lumot oladi. Maxfiy ma’lumot yozmang.',
  },
  ru: {
    writing: 'ИИ готовит ответ…', cancel: 'Остановить', stopped: 'Ответ остановлен.',
    offline: 'Не удалось получить ответ ИИ. Попробуйте позже.', label: 'Комментарий ИИ',
    info: 'Локальный ИИ получает вопрос, недавний диалог и краткую сводку отчёта. Не вводите личные данные.',
  },
  en: {
    writing: 'AI is composing a reply…', cancel: 'Stop', stopped: 'Reply stopped.',
    offline: 'AI could not respond. Please try again later.', label: 'AI insight',
    info: 'Local AI receives your question, recent chat and a brief report summary. Keep private information out.',
  },
};

type Turn = { question: string; answer: string; context?: string; comment?: string };
export async function streamChat(language: keyof typeof chatCopy, current: Turn, prior: Turn[],
  signal: AbortSignal, append: (sentence: string) => void) {
  const history = prior.slice(0, current.answer ? 1 : 2).reverse().map(h => ({
    question: h.question.slice(0, 90),
    answer: (h.context ?? [h.answer, h.comment].filter(Boolean).join(' ')).slice(0, 130),
  })).filter(h => h.answer);
  const res = await api.stream('/analytics/assistant/chat', {
    language, question: current.question, projection: !!current.context,
    facts: (current.context ?? current.answer).slice(0, 230), history,
  }, signal);
  if (!res.body) return false;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (typeof event.text === 'string') append(event.text);
        if (event.done) return event.ok === true;
      }
    }
    return false;
  } finally {
    await reader.cancel().catch(() => {});
  }
}
