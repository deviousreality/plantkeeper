import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { config, flushPromises, shallowMount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PropagationPage from '../index.vue';
import PropagationDetail from '../[id].vue';

mockNuxtImport('useRoute', () => () => ({ params: { id: '7' } }));
mockNuxtImport('useRouter', () => () => ({ push: vi.fn() }));

describe('shared propagation views', () => {
  const stubs = {
    VSelect: { name: 'VSelect', props: ['label', 'items', 'prefix'], template: '<div />' },
    VTextField: { props: ['prefix'], template: '<div />' },
    VTextarea: { props: ['prefix'], template: '<div />' },
    VExpansionPanel: { template: '<div><slot name="text" /></div>' },
  };
  afterEach(() => {
    config.global.renderStubDefaultSlot = false;
    vi.unstubAllGlobals();
  });

  it('offers every plant for propagation and derives species filters from the records', async () => {
    config.global.renderStubDefaultSlot = true;
    vi.stubGlobal(
      '$fetch',
      vi.fn((path: string) => {
        if (path === '/api/plants') return Promise.resolve([{ id: 2, name: 'Shared plant' }]);
        return Promise.resolve({ data: [{ id: 7, plantId: 2, plantName: 'Shared plant', species: 'Monstera' }] });
      })
    );
    const wrapper = shallowMount(PropagationPage, { global: { stubs } });
    await flushPromises();
    const selects = wrapper.findAllComponents({ name: 'VSelect' });
    const plantSelect = selects.find((select) => select.props('label') === 'Plant');
    const speciesSelect = selects.find((select) => select.props('label') === 'Plant Species');
    expect(plantSelect?.props('items')).toEqual([{ title: 'Shared plant', value: 2 }]);
    expect(speciesSelect?.props('items')).toEqual([{ title: 'Monstera', value: 'Monstera' }]);
    wrapper.unmount();
  });

  it('shows the shared plant name and species from the detail response', async () => {
    config.global.renderStubDefaultSlot = true;
    vi.stubGlobal(
      '$fetch',
      vi.fn((path: string) => {
        if (path === '/api/plants') return Promise.resolve([{ id: 2, name: 'Shared plant' }]);
        return Promise.resolve({
          data: {
            id: 7,
            plantId: 2,
            plantName: 'Shared plant',
            species: 'Monstera',
            notes: '<img src=x onerror=alert(1)>',
          },
        });
      })
    );
    const wrapper = shallowMount(PropagationDetail, { global: { stubs } });
    await flushPromises();
    expect(wrapper.text()).toContain('Shared plant');
    expect(wrapper.text()).toContain('Monstera');
    expect(wrapper.text()).toContain('<img src=x onerror=alert(1)>');
    expect(wrapper.find('.preserve-note-lines img').exists()).toBe(false);
    wrapper.unmount();
  });
});
