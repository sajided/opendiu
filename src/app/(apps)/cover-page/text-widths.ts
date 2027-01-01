/** How wide each character is in the PDF's built-in fonts, in thousandths of the text size. */
type Widths = [width: number, characters: string][];

const regular: Widths = [
  [191, "'"],
  [222, "ijl‘’‚"],
  [260, "|¦"],
  [278, " !,./:;I[\\]ft ·ÌÍÎÏìíîï"],
  [333, "()-`r¡¨¯²³´¸¹ˆ˜“”„‹›"],
  [334, "{}"],
  [350, "•"],
  [355, "\""],
  [365, "º"],
  [370, "ª"],
  [389, "*"],
  [400, "°"],
  [469, "^"],
  [500, "JcksvxyzçýÿšŸž"],
  [537, "¶"],
  [556, "#$0123456789?L_abdeghnopqu¢£¤¥§«µ»àáâãäåèéêëðñòóôõöùúûüþƒ–†‡€"],
  [584, "+<=>~¬±×÷"],
  [611, "FTZ¿ßøŽ"],
  [667, "&ABEKPSVXYÀÁÂÃÄÅÈÉÊËÝÞŠ"],
  [722, "CDHNRUwÇÐÑÙÚÛÜ"],
  [737, "©®"],
  [778, "GOQÒÓÔÕÖØ"],
  [833, "Mm"],
  [834, "¼½¾"],
  [889, "%æ"],
  [944, "Wœ"],
  [1000, "ÆŒ—…‰™"],
  [1015, "@"],
];

const bold: Widths = [
  [238, "'"],
  [278, " ,./I\\ijl ·ÌÍÎÏìíîï‘’‚"],
  [280, "|¦"],
  [333, "!()-:;[]`ft¡¨¯²³´¸¹ˆ˜‹›"],
  [350, "•"],
  [365, "º"],
  [370, "ª"],
  [389, "*r{}"],
  [400, "°"],
  [474, "\""],
  [500, "zž“”„"],
  [556, "#$0123456789J_aceksvxy¢£¤¥§«¶»àáâãäåçèéêëýÿšŸƒ–†‡€"],
  [584, "+<=>^~¬±×÷"],
  [611, "?FLTZbdghnopquµ¿ßðñòóôõöøùúûüþŽ"],
  [667, "EPSVXYÈÉÊËÝÞŠ"],
  [722, "&ABCDHKNRUÀÁÂÃÄÅÇÐÑÙÚÛÜ"],
  [737, "©®"],
  [778, "GOQwÒÓÔÕÖØ"],
  [833, "M"],
  [834, "¼½¾"],
  [889, "%mæ"],
  [944, "Wœ"],
  [975, "@"],
  [1000, "ÆŒ—…‰™"],
];

function lookUp(widths: Widths) {
  return new Map(widths.flatMap(([width, characters]) => [...characters].map((character) => [character, width] as const)));
}

const fonts = { regular: lookUp(regular), bold: lookUp(bold) };

export function textWidth(text: string, size: number, isBold = false) {
  const font = isBold ? fonts.bold : fonts.regular;
  let total = 0;
  for (const character of text) total += font.get(character) ?? 600;
  return (total / 1000) * size;
}

/** The built-in fonts have English and most European letters, but no Bangla. */
export function canPrint(text: string) {
  return [...text].every((character) => fonts.regular.has(character) && fonts.bold.has(character));
}
