import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LoadingState from '../components/ui/LoadingState';
import RolePill from '../components/ui/RolePill';
import StatusBadge from '../components/ui/StatusBadge';
import StatCard from '../components/ui/StatCard';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import FormField from '../components/ui/FormField';

describe('UI primitives & skeletons', () => {
  it.each(['page', 'cards', 'table'])(
    'renders LoadingState %s variant with role="status" and animate-pulse skeletons',
    (variant) => {
      const { container } = render(<LoadingState message="Loading rooms..." variant={variant} />);
      const status = screen.getByRole('status');
      expect(status).toHaveTextContent('Loading rooms...');
      expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
    }
  );

  it('normalizes RolePill labels for Proctor and Test taker', () => {
    render(
      <div>
        <RolePill role="PROCTOR" />
        <RolePill role="TEST_TAKER" />
      </div>
    );
    expect(screen.getByText('Proctor')).toBeInTheDocument();
    expect(screen.getByText('Test taker')).toBeInTheDocument();
  });

  it('renders StatusBadge semantic labels across exam, material, and triage states', () => {
    render(
      <div>
        <StatusBadge status="VERIFIED" />
        <StatusBadge status="NEEDS_WATCHING" />
        <StatusBadge status="Completed" />
        <StatusBadge status="Processing" />
        <StatusBadge status="Failed" />
        <StatusBadge status="Live exam" variant="chip" />
        <StatusBadge status="Upcoming" variant="chip" />
        <StatusBadge status="Draft" variant="chip" />
      </div>
    );
    expect(screen.getByText('Verified')).toHaveClass('bg-[#ecfdf5]');
    expect(screen.getByText('Needs Watching')).toHaveClass('bg-[#fffbeb]');
    expect(screen.getByText('Completed')).toHaveClass('bg-[#ecfdf5]');
    expect(screen.getByText('Processing')).toHaveClass('bg-[#eff6ff]');
    expect(screen.getByText('Failed')).toHaveClass('bg-[#fff1f2]');
    expect(screen.getByText('Live exam')).toHaveClass('rounded-[8px]');
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
  });

  it('renders StatCard value, label, and detail', () => {
    render(<StatCard label="Rooms I proctor" value={4} detail="Active this term" tone="Positive" />);
    expect(screen.getByText('Rooms I proctor')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Active this term')).toHaveClass('text-[#0f766e]');
  });

  it('handles Modal open, close button, and Escape key', () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Create room" description="Enter room details" onClose={onClose}>
        <p>Modal content</p>
      </Modal>
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Modal content')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /close modal/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('triggers EmptyState and ErrorState actions and preserves FormField htmlFor/select', () => {
    const onEmptyAction = vi.fn();
    const onRetry = vi.fn();

    render(
      <div>
        <EmptyState title="No rooms" message="Create one" actionLabel="Create room" onAction={onEmptyAction} />
        <ErrorState title="Failed" message="Network issue" actionLabel="Retry" onAction={onRetry} />
        <FormField label="Difficulty" name="difficulty" select defaultValue="MEDIUM">
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
        </FormField>
      </div>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Create room' }));
    expect(onEmptyAction).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    const select = screen.getByLabelText('Difficulty');
    expect(select).toHaveAttribute('id', 'difficulty');
    expect(select.tagName).toBe('SELECT');
  });
});
