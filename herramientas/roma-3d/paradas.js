// az: desde dónde mira la cámara (0 = norte, 90 = este), el: altura en grados, r: distancia en metros
export const PARADAS = [
  { nombre: 'San Pietro in Vincoli', corto: 'S. Pietro in Vincoli', hora: '9:30', texto: 'Adentro está el Moisés de Miguel Ángel. Entrada gratis. Va primero porque cierra al mediodía.', mira: [41.89378, 12.49325], pin: [41.89378, 12.49318], pinAlto: 24, alto: 8, az: 255, el: 30, r: 135, giro: 45 },
  { nombre: 'Mirador de Via Nicola Salvi', corto: 'Mirador del Coliseo', hora: '10:15', texto: 'La mejor foto del Coliseo: se lo ve de frente y desde arriba, sin pagar.', camino: 'Bajando por Via delle Terme di Tito.', mira: [41.8904, 12.4922], alto: 20, az: 12, el: 17, r: 215, giro: 34 },
  { nombre: 'Coliseo y Arco de Constantino', corto: 'Arco de Constantino', hora: '10:30', texto: 'La vuelta al Coliseo por afuera y el arco, que está justo al lado.', camino: 'Rodeando el Coliseo por afuera.', mira: [41.8898, 12.49085], pin: [41.88978, 12.49063], pinAlto: 25, alto: 12, az: 222, el: 15, r: 135, giro: 46 },
  { nombre: 'Via dei Fori Imperiali', corto: 'Fori Imperiali', hora: '10:50', texto: 'La avenida con ruinas de los dos lados: el Foro Romano a la izquierda y los foros imperiales a la derecha.', camino: 'Por la vereda, sin entrar al Foro.', mira: [41.8928, 12.4872], alto: 6, az: 118, el: 24, r: 260, giro: 40 },
  { nombre: 'Mirador del Campidoglio', corto: 'Mirador del Foro', hora: '11:15', texto: 'Desde atrás de la plaza se ve todo el Foro Romano, con el Coliseo al fondo. Es la vista que reemplaza a la entrada.', camino: 'Hay una subida corta hasta la plaza.', mira: [41.8922, 12.4852], pin: [41.89255, 12.48375], alto: 4, az: 272, el: 19, r: 175, giro: 18 },
  { nombre: 'Altare della Patria', corto: 'Altare della Patria', hora: '11:45', texto: 'La entrada general es gratis. El ascensor a la terraza de arriba de todo se paga y no hace falta.', mira: [41.89455, 12.4830], pin: [41.89455, 12.4831], pinAlto: 78, alto: 26, az: 335, el: 14, r: 205, giro: 50 },
  { nombre: 'Circo Massimo', corto: 'Circo Massimo', hora: '12:25', texto: 'La pista de carreras de carros, hoy un parque abierto, con el Palatino atrás.', camino: 'Es el tramo más largo.', mira: [41.8864, 12.4857], alto: 4, az: 205, el: 24, r: 330, giro: 45 },
  { nombre: 'Jardín de los Naranjos', corto: 'Los Naranjos', hora: '12:45', texto: 'Mirador sobre el Tíber con San Pedro al fondo. Gratis.', camino: 'Subiendo el Aventino.', sanPedro: true, mira: [41.8850, 12.4800], alto: 6, az: 135, el: 19, r: 165, giro: 45 },
  { nombre: 'La cerradura del Aventino', corto: 'La cerradura', hora: '13:05', texto: 'Se mira por la cerradura del portón y aparece la cúpula de San Pedro justo en el medio. Después, a almorzar a Testaccio.', cerradura: true },
];
export const LUGARES = [
  ['Coliseo', 41.8902, 12.4922, 54], ['Foro Romano', 41.8925, 12.4853, 14], ['Palatino', 41.8888, 12.4870, 18], ['Basílica de Majencio', 41.8919, 12.4884, 34],
  ['Arco de Tito', 41.8907, 12.4886, 22], ['Columna de Trajano', 41.8958, 12.48428, 44], ['Plaza del Campidoglio', 41.8933, 12.4828, 28], ['Río Tíber', 41.8869, 12.4787, 8], ['Mercados de Trajano', 41.8957, 12.4862, 34],
];
