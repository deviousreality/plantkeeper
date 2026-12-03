import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { flushPromises, shallowMount } from '@vue/test-utils';
import { ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PlantPage from '../index.vue';

const authState = vi.hoisted(() => ({ userId: 1 }));
mockNuxtImport('useAuth', () => () => ({ user: ref({ id: authState.userId }) }));
mockNuxtImport('useRoute', () => () => ({ params: { id: '1' } }));
mockNuxtImport('useRouter', () => () => ({ push: vi.fn() }));

describe('plant detail deletion control', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    { creatorId: 1, visible: true },
    { creatorId: 2, visible: false },
  ])('shows the delete control only to the creator', async ({ creatorId, visible }) => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ id: 1, user_id: creatorId, name: 'Plant' }));
    const wrapper = shallowMount(PlantPage);
    await flushPromises();
    expect(wrapper.find('[data-testid="delete-plant"]').exists()).toBe(visible);
    wrapper.unmount();
  });
});
