// An amount written out: 45000.5 NGN -> "Forty-five thousand naira and fifty kobo only".
// client/src/words.js is an identical copy so the form can show it live (a test keeps them in step).
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion'];

const CURRENCY_WORDS = {
  NGN: ['naira', 'naira', 'kobo', 'kobo'],
  USD: ['dollar', 'dollars', 'cent', 'cents'],
  GBP: ['pound', 'pounds', 'penny', 'pence'],
  EUR: ['euro', 'euros', 'cent', 'cents'],
  GHS: ['cedi', 'cedis', 'pesewa', 'pesewas'],
  KES: ['shilling', 'shillings', 'cent', 'cents'],
  ZAR: ['rand', 'rand', 'cent', 'cents'],
};

function belowThousand(n) {
  const parts = [];
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds) parts.push(`${ONES[hundreds]} hundred`);
  if (rest) {
    let word;
    if (rest < 20) word = ONES[rest];
    else word = TENS[Math.floor(rest / 10)] + (rest % 10 ? `-${ONES[rest % 10]}` : '');
    parts.push(hundreds ? `and ${word}` : word);
  }
  return parts.join(' ');
}

export function integerInWords(n) {
  let int = Math.floor(Math.abs(Number(n) || 0));
  if (int === 0) return 'zero';
  const groups = [];
  while (int > 0 && groups.length < SCALES.length) {
    groups.push(int % 1000);
    int = Math.floor(int / 1000);
  }
  const out = [];
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    if (!groups[i]) continue;
    let chunk = belowThousand(groups[i]);
    if (SCALES[i]) chunk += ` ${SCALES[i]}`;
    // "one thousand and five": a small last group after a bigger one takes "and"
    if (i === 0 && out.length && groups[0] < 100) chunk = `and ${chunk}`;
    out.push(chunk);
  }
  return out.join(' ');
}

const unit = (n, one, many) => (n === 1 ? one : many);
const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function amountInWords(amount, currency = 'NGN') {
  const value = Math.round((Math.abs(Number(amount) || 0) + Number.EPSILON) * 100);
  const major = Math.floor(value / 100);
  const minor = value % 100;
  const [one, many, minorOne, minorMany] = CURRENCY_WORDS[currency] || [currency, currency, 'cent', 'cents'];

  let text = `${integerInWords(major)} ${unit(major, one, many)}`;
  if (minor) text += ` and ${integerInWords(minor)} ${unit(minor, minorOne, minorMany)}`;
  return `${sentence(text)} only`;
}
