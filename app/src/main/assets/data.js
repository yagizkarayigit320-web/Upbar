/* Başlangıç programı. [isim, set, tekrarMin, tekrarMax, dinlenmeMin(sn), dinlenmeMax(sn), ek] */
const DEFAULT_PROGRAM = [
  [1, 'Upper A (Üst Vücut)', [
    ['Incline Dumbbell Press',3,8,10,90],
    ['Peck Deck',3,10,12,60],
    ['Lateral Raise',4,12,15,60],
    ['Lat Pulldown',3,8,10,90],
    ['Seated Cable Row',3,10,12,90],
    ['Rope Pushdown',3,10,12,60],
    ['Hammer Curl',3,10,12,60],
    ['Face Pull',4,12,15,60,60,{optional:true}]]],
  [2, 'Lower A (Alt Vücut)', [
    ['Leg Press',3,6,8,120,180],
    ['Romanian Deadlift (RDL)',3,8,10,120],
    ['Leg Extension',3,12,15,60],
    ['Lying / Seated Leg Curl',3,10,12,60],
    ['Standing Calf Raise',4,12,15,60],
    ['Cable Crunch',3,12,15,60]]],
  [4, 'Upper B (Üst Vücut)', [
    ['Machine Bench Press',3,8,10,90],
    ['Machine Shoulder Press',3,8,10,90],
    ['Lateral Raise',4,12,15,60],
    ['T-Bar Row',4,8,10,90],
    ['Reverse Peck Deck',4,12,12,60],
    ['Z Bar Curl',3,10,12,60],
    ['Cable Overhead Triceps Extension',3,10,12,60]]],
  [5, 'Lower B (Alt Vücut)', [
    ['Deadlift',3,5,5,180],
    ['Hack Squat',2,8,10,90],
    ['Leg Press',2,10,12,90],
    ['Seated Leg Curl',3,12,15,60],
    ['Seated Calf Raise',4,12,15,60],
    ['Plank',3,45,60,60,60,{unit:'sn'}]]]
];
