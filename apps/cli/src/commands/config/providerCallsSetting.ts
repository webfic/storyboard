import { riskNoticeLines } from '@/commands/hiddenProviderSwitch';
import type { DoctorCheck } from '@/commands/doctorCheck';
import type { CommandOutcome } from '@/commands/outcome';
import { failure, success } from '@/commands/outcomes';
import type { CliContainer } from '@/container';
import type { ProviderCallLimit } from '@storyboard/story-settings';
import {
  fewestCallsTogether,
  isCallsTogetherInRange,
  mostCallsTogether,
  providerCallsTogetherKey,
  type AiProviderId,
} from '@storyboard/story-contracts';

export const providerCallsKeyPattern: RegExp = /^providers\.([a-z-]+)\.callsTogether$/;

export class ProviderCallsSetting {
  public constructor(
    private readonly container: CliContainer,
    private readonly providerId: AiProviderId,
  ) {}

  public describeLimit(): string {
    const { callsTogether }: ProviderCallLimit = this.readLimit();

    return callsTogether === undefined ? '제한 없음' : `${callsTogether}건`;
  }

  public describeOrigin(): string {
    return this.readLimit().origin === 'user' ? '공통' : '기본값';
  }

  public describeUnusedValue(): string | undefined {
    const { unacknowledged }: ProviderCallLimit = this.readLimit();

    return unacknowledged === undefined
      ? undefined
      : `적힌 ${unacknowledged}건은 위험 고지에 동의하지 않아 쓰지 않습니다`;
  }

  public async set(raw: string): Promise<CommandOutcome> {
    const { settings, homePaths } = this.container;
    const key: string = providerCallsTogetherKey(this.providerId);
    const callsTogether: number = Number(raw);
    if (!isCallsTogetherInRange(callsTogether)) {
      return failure(
        `${key} 값은 ${fewestCallsTogether} 이상 ${mostCallsTogether} 이하의 정수여야 합니다: ${raw}`,
      );
    }

    if (settings.needsCallsAcknowledgement(this.providerId, callsTogether)) {
      const refusal: CommandOutcome | undefined = await this.askToAcceptRisk(callsTogether);
      if (refusal !== undefined) {
        return refusal;
      }

      await settings.acknowledgeProviderCallsTogether(this.providerId, callsTogether);
    }

    await settings.setProviderCallsTogether(this.providerId, callsTogether);
    return success(`${key} = ${callsTogether} 저장했습니다: ${homePaths.configFile}`, {
      key,
      value: callsTogether,
      origin: 'user',
      file: homePaths.configFile,
    });
  }

  public async unset(): Promise<CommandOutcome> {
    const { settings, homePaths } = this.container;
    const key: string = providerCallsTogetherKey(this.providerId);

    await settings.clearProviderCallsTogether(this.providerId);
    return success(`${key} 를 지웠습니다: ${homePaths.configFile}`, {
      key,
      file: homePaths.configFile,
      origin: 'default',
      value: null,
    });
  }

  public checkAcknowledgement(): DoctorCheck[] {
    const unusedValue: string | undefined = this.describeUnusedValue();
    if (unusedValue === undefined) {
      return [];
    }

    return [
      {
        status: 'warn',
        label: '한 번에 받는 호출 수',
        detail: `${this.providerId}: ${unusedValue}. 기본값 ${this.describeLimit()}으로 돕니다. 올리려면 config set 으로 다시 적고 고지에 동의하고, 아니면 지우세요.`,
        fix: `storyboard config unset ${providerCallsTogetherKey(this.providerId)}`,
      },
    ];
  }

  private readLimit(): ProviderCallLimit {
    return this.container.settings.getProviderCallLimit(this.providerId);
  }

  private async askToAcceptRisk(callsTogether: number): Promise<CommandOutcome | undefined> {
    const { prompter } = this.container;
    if (prompter === undefined) {
      return failure(
        '기본값보다 올리려면 위험 고지를 읽고 직접 동의해야 합니다. 터미널에서 다시 실행하세요.',
      );
    }

    const isAccepted: boolean | undefined = await prompter.choose({
      title: `한 번에 받는 호출 수를 ${callsTogether}건으로 올리기 전에 확인해 주세요.`,
      details: riskNoticeLines(),
      options: [
        { label: '아니요, 올리지 않습니다', value: false },
        { label: '예 — 이 위험을 이해했고 내 책임으로 올립니다.', value: true },
      ],
    });

    return isAccepted === true
      ? undefined
      : failure('올리지 않았습니다. 설정은 바뀌지 않았습니다.');
  }
}
