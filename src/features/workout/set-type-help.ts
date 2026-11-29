import type { SetType } from '@/domain/types';

export interface SetTypeHelp {
  type: SetType;
  badge: string;
  title: string;
  description: string;
}

export const SET_TYPE_HELP: SetTypeHelp[] = [
  { type: 'normal', badge: '1', title: 'Normal', description: 'Série de trabalho. O número é a ordem da série no exercício.' },
  { type: 'warmup', badge: 'A', title: 'Aquecimento', description: 'Série leve para preparar o movimento. Não conta para volume nem recordes.' },
  { type: 'drop', badge: 'D', title: 'Drop set', description: 'Logo após a série anterior, reduz a carga e continua sem descanso.' },
  { type: 'failure', badge: 'F', title: 'Até a falha', description: 'Série levada até não conseguir fazer mais uma repetição com boa execução.' },
];
