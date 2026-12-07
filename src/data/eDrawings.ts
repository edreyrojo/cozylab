export interface EDrawing {
  sprite: string;
  title: string;
  note: string;
  level: number;
}

/** Los dibujos que E. fue dejando a lo largo del recorrido. */
export const E_DRAWINGS: EDrawing[] = [
  {
    sprite: 'dibujo_laboratorio',
    title: 'El laboratorio',
    level: 1,
    note: 'El laboratorio que dibujé de pequeño. — E.'
  },
  {
    sprite: 'dibujo_kika',
    title: 'Kika',
    level: 1,
    note: 'Kika, un ojo azul y otro verde. — E.'
  },
  {
    sprite: 'dibujo_hoja',
    title: 'La hoja',
    level: 2,
    note: 'Una hoja del campus que me recordó a ti. — E.'
  },
  {
    sprite: 'dibujo_cohete',
    title: 'El cohete',
    level: 3,
    note: 'Un cohete dibujado de pequeño. — E.'
  },
  {
    sprite: 'dibujo_adn',
    title: 'Dos hélices',
    level: 4,
    note: 'Dos hélices y un corazón. — E.'
  },
  {
    sprite: 'dibujo_nosotros',
    title: 'Nosotros',
    level: 5,
    note: 'Mimo, yo y Kika en tu laboratorio. — E.'
  }
];
