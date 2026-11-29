import { fireEvent, render, screen } from '@testing-library/react-native';
import { LineChart } from '@/ui/components/LineChart';

const fmt = (v: number) => `${v} kg`;

describe('LineChart', () => {
  it('avisa com poucos dados', async () => {
    await render(<LineChart values={[80]} formatValue={fmt} />);
    expect(screen.getByText('Treine mais vezes para ver o gráfico')).toBeTruthy();
    expect(screen.getByText('80 kg')).toBeTruthy();
  });

  it('desenha pontos e mostra mínimo e máximo', async () => {
    await render(<LineChart values={[80, 85, 82.5]} formatValue={fmt} />);
    await fireEvent(screen.getByTestId('line-chart'), 'layout', { nativeEvent: { layout: { width: 300, height: 160, x: 0, y: 0 } } });
    expect(screen.getByText('85 kg')).toBeTruthy();
    expect(screen.getByText('80 kg')).toBeTruthy();
    expect(screen.getAllByTestId('line-chart-point')).toHaveLength(3);
  });
});
