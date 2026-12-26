import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'screenshots/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
