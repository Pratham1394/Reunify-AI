import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { ReportForm } from '../components/items/ReportForm';
import { MatchCard } from '../components/items/MatchCard';
import { VerificationModal } from '../components/workflow/VerificationModal';
import type { MatchItem } from '../types';

describe('Reunify AI Frontend Components & Accessibility', () => {
  it('validates ReportForm and has no axe accessibility violations', async () => {
    const onSubmitted = vi.fn();
    const { container } = render(<ReportForm mode="lost" onSubmitted={onSubmitted} />);

    // Submit empty form -> should show accessible alert
    const submitBtn = screen.getByRole('button', { name: /Submit Lost Report/i });
    await userEvent.click(submitBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 3 characters/i);

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('renders MatchCard explainable score breakdown without axe violations', async () => {
    const sampleMatch: MatchItem = {
      id: 'm1',
      lost_item_id: 'l1',
      found_item_id: 'f1',
      total_score: 88,
      vision_score: 82,
      vision_method: 'perceptual_hash_rgb_fallback',
      description_score: 91,
      time_score: 95,
      location_score: 100,
      explanation: [
        { factor: 'Description', score: 91, weight: 35, detail: 'Same category. Shared terms: leather, wallet.' },
        { factor: 'Vision', score: 82, weight: 25, detail: 'Visual match 82% via Perceptual Hash + RGB Fallback.' },
        { factor: 'Location', score: 100, weight: 20, detail: 'Exact location match (Main Library).' },
        { factor: 'Time', score: 95, weight: 20, detail: 'Found 1.5 hrs after item was lost.' },
      ],
      status: 'SUGGESTED',
      created_at: new Date().toISOString(),
      lostItem: {
        id: 'l1',
        type: 'lost',
        reporter_id: 'user-alex',
        title: 'Brown Leather Wallet',
        category: 'Wallets & Bags',
        description: 'Dark brown wallet',
        extracted_tags: '[]',
        image_path: null,
        image_alt: 'Brown wallet',
        location_name: 'Main Library',
        latitude: 28.545,
        longitude: 77.1926,
        occurred_at: new Date().toISOString(),
        status: 'MATCHED',
        private_attributes_question: 'What sticker is inside?',
        has_private_verification: true,
        created_at: new Date().toISOString(),
      },
      foundItem: {
        id: 'f1',
        type: 'found',
        reporter_id: 'user-priya',
        title: 'Found Brown Wallet',
        category: 'Wallets & Bags',
        description: 'Found brown wallet in library',
        extracted_tags: '[]',
        image_path: null,
        image_alt: 'Found wallet',
        location_name: 'Main Library',
        latitude: 28.545,
        longitude: 77.1926,
        occurred_at: new Date().toISOString(),
        status: 'MATCHED',
        private_attributes_question: null,
        has_private_verification: false,
        created_at: new Date().toISOString(),
      },
      latestVerification: null,
      recoveryCase: null,
    };

    const { container } = render(
      <MatchCard match={sampleMatch} onVerify={vi.fn()} onOpenRecovery={vi.fn()} />
    );

    expect(screen.getByText(/88% Candidate Score/i)).toBeInTheDocument();
    expect(screen.getByText(/AI Match Detective/i)).toBeInTheDocument();
    expect(screen.getByText(/NOT proof of ownership/i)).toBeInTheDocument();
    expect(screen.getByText(/Positive Evidence/i)).toBeInTheDocument();
    expect(screen.getByText(/Recovery Case Tracker/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Verify Ownership/i })).toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('supports multilingual voice button fallback on ReportForm', async () => {
    render(<ReportForm mode="found" onSubmitted={vi.fn()} />);
    const langSelect = screen.getByLabelText(/Voice dictation language/i);
    expect(langSelect).toBeInTheDocument();

    const dictateBtn = screen.getByRole('button', { name: /Dictate description with microphone/i });
    await userEvent.click(dictateBtn);
    expect(screen.getByText(/not supported in this browser/i)).toBeInTheDocument();
  });

  it('closes VerificationModal when Escape key is pressed', async () => {
    const onClose = vi.fn();
    const mockMatch = {
      id: 'm1',
      lostItem: { private_attributes_question: 'What color is the tag?' },
    } as unknown as MatchItem;

    render(<VerificationModal match={mockMatch} onClose={onClose} onCompleted={vi.fn()} />);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
