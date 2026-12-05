import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { changePassword, forgetOpen, lockState, LockError, openDevice, rememberOpen, saveStore, setup, unlock, wipe } from './vault';

const reason = (p: Promise<unknown>) => p.then(() => 'ok', (e: LockError) => e.reason);

describe('이 기기 잠금', () => {
  it('암호 없이 넣은 자료를 수동 잠금과 다시 열기 뒤에도 보존한다', async () => {
    await wipe();
    const first = await openDevice();
    const students = [{ id: '1-1-1', name: '테스트' }];
    await saveStore(first!.key, 'students', students);
    const reopened = await openDevice();
    expect(reopened?.data.students).toEqual(students);
    await setup('password1', reopened!.data);
    expect(await openDevice()).toBeNull();
    const unlocked = await unlock('password1');
    expect(unlocked.data.students).toEqual(students);
    await rememberOpen(unlocked.key);
    expect((await openDevice())?.data.students).toEqual(students);
    await forgetOpen();
    expect(await openDevice()).toBeNull();
    await wipe();
  });
  it('정하기 → 저장 → 풀기 → 틀림 5번 대기 → 바꾸기 → 지우기', async () => {
    expect(await lockState()).toEqual({ kind: 'new' });
    await expect(setup('abc')).rejects.toThrow();
    const { key } = await setup('password1');
    await saveStore(key, 'students', [{ id: '3-1-1', name: '김하나' }]);
    expect((await lockState()).kind).toBe('locked');

    expect((await unlock('password1')).data.students).toEqual([{ id: '3-1-1', name: '김하나' }]);
    for (let i = 0; i < 4; i++) expect(await reason(unlock('nope'))).toBe('wrong');
    expect(await reason(unlock('nope'))).toBe('wait');
    expect(await reason(unlock('password1'))).toBe('wait'); // 대기 중에는 맞는 암호도 기다린다
    const later = Date.now() + 31_000;
    expect((await unlock('password1', later)).data.students).toHaveLength(1);

    const data = (await unlock('password1', later)).data;
    await changePassword('password1', 'password2', data, later);
    expect(await reason(unlock('password1', later))).toBe('wrong');
    expect((await unlock('password2', later)).data.students).toHaveLength(1);

    await wipe();
    expect(await lockState()).toEqual({ kind: 'new' });
  }, 30_000);
});
