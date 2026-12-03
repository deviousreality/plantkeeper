import { getPasswordMinimum } from '~/server/utils/password-policy';

export default defineEventHandler(() => ({ minimumPasswordLength: getPasswordMinimum() }));
