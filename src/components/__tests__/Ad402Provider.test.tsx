import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Ad402Provider, useAd402Config } from '../Ad402Provider';

const ValidConfig = {
  websiteId: 'test-site',
  walletAddress: 'GBVZQRLAIHEZKREIZPNVEKEWJTAQVFVJBSXZJV3BRVVHLKLQQ3XL4NEL',
};

const ReadConfig = () => {
  const config = useAd402Config();
  return <div data-testid="config">{JSON.stringify(config)}</div>;
};

describe('Ad402Provider', () => {
  it('renders children when config is valid', () => {
    render(
      <Ad402Provider config={ValidConfig}>
        <div>hello</div>
      </Ad402Provider>
    );
    expect(screen.getByText('hello')).toBeInTheDocument();
  });

  it('shows error when websiteId is missing', () => {
    render(
      <Ad402Provider config={{ websiteId: '', walletAddress: ValidConfig.walletAddress }}>
        <div>hidden</div>
      </Ad402Provider>
    );
    expect(screen.getByText(/websiteId is required/i)).toBeInTheDocument();
    expect(screen.queryByText('hidden')).not.toBeInTheDocument();
  });

  it('shows error when walletAddress is missing', () => {
    render(
      <Ad402Provider config={{ websiteId: ValidConfig.websiteId, walletAddress: '' }}>
        <div>hidden</div>
      </Ad402Provider>
    );
    expect(screen.getByText(/walletAddress is required/i)).toBeInTheDocument();
    expect(screen.queryByText('hidden')).not.toBeInTheDocument();
  });

  it('shows error when walletAddress is not a valid Stellar address', () => {
    render(
      <Ad402Provider config={{ websiteId: ValidConfig.websiteId, walletAddress: 'not-an-address' }}>
        <div>hidden</div>
      </Ad402Provider>
    );
    expect(screen.getByText(/valid Stellar address/i)).toBeInTheDocument();
    expect(screen.queryByText('hidden')).not.toBeInTheDocument();
  });

  it('provides correct default apiBaseUrl via context', () => {
    render(
      <Ad402Provider config={ValidConfig}>
        <ReadConfig />
      </Ad402Provider>
    );
    const config = JSON.parse(screen.getByTestId('config').textContent!);
    expect(config.apiBaseUrl).toBe('https://ad402.io');
  });

  it('allows overriding apiBaseUrl', () => {
    render(
      <Ad402Provider config={{ ...ValidConfig, apiBaseUrl: 'https://custom.api.com' }}>
        <ReadConfig />
      </Ad402Provider>
    );
    const config = JSON.parse(screen.getByTestId('config').textContent!);
    expect(config.apiBaseUrl).toBe('https://custom.api.com');
  });

  it('merges default theme with provided theme', () => {
    render(
      <Ad402Provider config={{ ...ValidConfig, theme: { primaryColor: '#ff0000' } }}>
        <ReadConfig />
      </Ad402Provider>
    );
    const config = JSON.parse(screen.getByTestId('config').textContent!);
    expect(config.theme.primaryColor).toBe('#ff0000');
    expect(config.theme.backgroundColor).toBe('#ffffff');
  });
});
