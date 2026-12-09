import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import TarsiMascot from '../components/brand/TarsiMascot';
import BrandMark, { BrandWordmark, TarsIQEye } from '../components/brand/BrandMark';

describe('TarsiMascot & Brand components', () => {
  it.each([40, 96, 160, 280, 300])(
    'renders the local tarsIQ mascot logo at size %i without remote URLs',
    (size) => {
      const { container } = render(<TarsiMascot size={size} />);
      const mascot = screen.getByTestId('tarsi-mascot');
      expect(mascot).toHaveStyle({ width: `${size}px`, height: `${size}px` });
      expect(mascot).toHaveAttribute('aria-hidden', 'true');

      const img = container.querySelector('img');
      expect(img).toBeInTheDocument();
      const src = img?.getAttribute('src') || '';
      expect(src).not.toBe('');
      expect(src).not.toMatch(/^https?:/i);
    }
  );

  it('supports accessible non-decorative mode', () => {
    render(<TarsiMascot size={144} decorative={false} alt="Tarsi graduation mascot" />);
    const img = screen.getByRole('img', { name: 'Tarsi graduation mascot' });
    expect(img).not.toHaveAttribute('aria-hidden');
  });

  it('renders BrandMark, BrandWordmark, and preserves TarsIQEye', () => {
    const { container } = render(
      <div>
        <BrandMark size={34} />
        <TarsIQEye size={25} tone="inverse" />
        <BrandWordmark size={40} />
      </div>
    );
    expect(screen.getByText('tarsIQ')).toBeInTheDocument();
    expect(screen.getAllByTestId('tarsi-mascot')).toHaveLength(2);
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });
});
