import { render, screen } from '@testing-library/react-native';
import { resolveExerciseImage } from '@/features/exercises/exercise-image';
import { ExerciseImage } from '@/features/exercises/ExerciseImage';

describe('resolveExerciseImage', () => {
  it('resolve URL completa, caminho do site e vazio', () => {
    expect(resolveExerciseImage(null)).toBeNull();
    expect(resolveExerciseImage('')).toBeNull();
    expect(resolveExerciseImage('https://x.supabase.co/a.jpg?v=1', '/gymapp')).toBe('https://x.supabase.co/a.jpg?v=1');
    expect(resolveExerciseImage('exercise-images/a.jpg', '/gymapp')).toBe('/gymapp/exercise-images/a.jpg');
    expect(resolveExerciseImage('/exercise-images/a.jpg', '')).toBe('/exercise-images/a.jpg');
  });
});

describe('ExerciseImage', () => {
  it('mostra a imagem ou o ícone', async () => {
    await render(<ExerciseImage url={null} width={40} height={40} accessibilityLabel="Imagem de Supino" />);
    expect(screen.getByLabelText('Imagem de Supino')).toBeTruthy();
    await render(<ExerciseImage url="https://x/a.jpg" width={40} height={40} accessibilityLabel="Imagem de Remada" />);
    expect(screen.getByLabelText('Imagem de Remada')).toBeTruthy();
  });
});
