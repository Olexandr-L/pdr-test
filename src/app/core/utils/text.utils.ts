const rules = new Intl.PluralRules('uk-UA');

/** "1 питання", "2 помилки", "5 помилок": the number with the right Ukrainian form. */
export function count(value: number, one: string, few: string, many: string): string {
    const category = rules.select(value);
    return `${value} ${category === 'one' ? one : category === 'few' ? few : many}`;
}

export const countQuestions = (value: number) => count(value, 'питання', 'питання', 'питань');
export const countMistakesText = (value: number) => count(value, 'помилка', 'помилки', 'помилок');
