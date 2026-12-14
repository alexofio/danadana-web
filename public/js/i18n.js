// Kiswahili first, English as the switch. Kiswahili wording needs a native check.

export const STRINGS = {
  sw: {
    tagline: 'Piga danadana. Usidondoshe mpira.',
    choose: 'Chagua uwanja',
    mtaani: 'Mtaani',
    ufukweni: 'Ufukweni',
    uwanjani: 'Uwanjani',
    mtaani_d: 'Uwanja wa mtaa. Hakuna vikwazo.',
    ufukweni_d: 'Upepo unasukuma mpira.',
    uwanjani_d: 'Kasi zaidi, alama zaidi.',
    practice: 'Mazoezi (bure)',
    ranked: 'Mashindano · tokeni 10',
    soon: 'Inakuja hivi karibuni',
    how: 'Jinsi ya kucheza',
    how1: 'Gusa pale mpira unapotua, duara linapofunga.',
    how2: 'Duara la pinki: telezesha kidole juu kwa mbwembwe.',
    how3: 'Mpira ukidondoka, raundi imeisha.',
    score: 'Alama',
    touches: 'Miguso',
    perfects: 'Safi kabisa',
    best: 'Rekodi yako',
    newBest: 'Rekodi mpya!',
    again: 'Cheza tena',
    back: 'Rudi',
    end_drop: 'Mpira umedondoka',
    end_early: 'Umewahi mno',
    end_wide: 'Umekosa mpira',
    end_cap: 'Muda umeisha',
    perfect: 'SAFI!',
    clean: 'Poa',
    trick: 'MBWEMBWE!',
    terms: 'Masharti',
    privacy: 'Faragha',
    play: 'Cheza kwa uwajibikaji',
    proto: 'Toleo la majaribio',
  },
  en: {
    tagline: 'Keep it up. Don’t drop the ball.',
    choose: 'Choose where to play',
    mtaani: 'The street',
    ufukweni: 'The beach',
    uwanjani: 'The stadium',
    mtaani_d: 'A neighbourhood pitch. No hazards.',
    ufukweni_d: 'Wind pushes the ball.',
    uwanjani_d: 'Faster, and worth more.',
    practice: 'Practice (free)',
    ranked: 'Ranked · 10 tokens',
    soon: 'Coming soon',
    how: 'How to play',
    how1: 'Tap where the ball lands, as the ring closes.',
    how2: 'Pink ring: swipe up for a trick.',
    how3: 'Drop the ball and the round is over.',
    score: 'Score',
    touches: 'Touches',
    perfects: 'Perfect',
    best: 'Your best',
    newBest: 'New best!',
    again: 'Play again',
    back: 'Back',
    end_drop: 'The ball dropped',
    end_early: 'Too early',
    end_wide: 'You missed the ball',
    end_cap: 'Time is up',
    perfect: 'PERFECT!',
    clean: 'Nice',
    trick: 'TRICK!',
    terms: 'Terms',
    privacy: 'Privacy',
    play: 'Play responsibly',
    proto: 'Test build',
  },
};

export function getLang() {
  try {
    const v = localStorage.getItem('dd_lang');
    if (v === 'sw' || v === 'en') return v;
  } catch {}
  return 'sw';
}

export function setLang(v) {
  try {
    localStorage.setItem('dd_lang', v);
  } catch {}
}
