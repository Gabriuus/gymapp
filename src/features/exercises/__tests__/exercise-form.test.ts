import { emptyExerciseForm, validateExerciseForm } from '@/features/exercises/exercise-form';

const existing = [{ name: 'Supino reto (barra)' }, { name: 'Elevação lateral' }];

describe('validateExerciseForm', () => {
  it('exige campos', () => {
    expect(validateExerciseForm(emptyExerciseForm(), existing)).toEqual({
      name: 'Dê um nome', trackingType: 'Escolha o tipo', primaryMuscle: 'Escolha o músculo', equipment: 'Escolha o equipamento',
    });
  });

  it('rejeita nome duplicado ignorando acentos e caixa', () => {
    const form = { ...emptyExerciseForm(), name: '  ELEVACAO lateral ', trackingType: 'weight_reps' as const, primaryMuscle: 'ombros', equipment: 'halteres' };
    expect(validateExerciseForm(form, existing)).toEqual({ name: 'Já existe um exercício com esse nome' });
  });

  it('aceita formulário completo', () => {
    const form = { ...emptyExerciseForm(), name: 'Remada Pendlay', trackingType: 'weight_reps' as const, primaryMuscle: 'costas', equipment: 'barra' };
    expect(validateExerciseForm(form, existing)).toEqual({});
  });

  it('limita o tamanho do nome', () => {
    const form = { ...emptyExerciseForm(), name: 'x'.repeat(81), trackingType: 'duration' as const, primaryMuscle: 'abdomen', equipment: 'nenhum' };
    expect(validateExerciseForm(form, existing).name).toBe('Use até 80 caracteres');
  });
});
