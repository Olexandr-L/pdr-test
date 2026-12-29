import type { QuestionWithCategory } from '../interfaces/questions.interfaces';

/** Address of the picture, relative to <base href>; null for a question without one. */
export const questionImage = ({ image, category, id }: QuestionWithCategory): string | null =>
    image ? `./assets/images/${category}/${id}.jpg` : null;
