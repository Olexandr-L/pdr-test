import { ChangeDetectionStrategy, Component, computed, effect, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { IconComponent } from '../icon/icon.component';

/** The last minutes are highlighted. */
const WARNING_SECONDS = 120;

@Component({
	selector: 'app-timer',
	imports: [IconComponent],
	templateUrl: './timer.component.html',
	styleUrl: './timer.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { '[class.warning]': 'warning()' },
})
export class TimerComponent {
	public readonly minutes = input<number>(20);

	public readonly timeEnd = output<void>();

	private readonly initTime = Date.now();
	private readonly totalSeconds = computed(() => this.minutes() * 60);
	private readonly tick = toSignal(interval(1000), { initialValue: 0 });

	public readonly remainingSeconds = computed(() => {
		const tickValue = this.tick(); // Update the tick value to trigger re-computation

		const elapsedSeconds = (Date.now() - this.initTime) / 1000;
		return Math.max(this.totalSeconds() - elapsedSeconds, 0);
	});

	protected readonly warning = computed(() => this.remainingSeconds() <= WARNING_SECONDS);

	/** For screen readers: only the moments that matter, not every second. */
	protected readonly announcement = computed(() => {
		const remaining = this.remainingSeconds();
		if (remaining <= 60) {
			return 'Залишилась 1 хвилина';
		}
		return remaining <= 300 ? 'Залишилось 5 хвилин' : '';
	});

	public readonly displayTime = computed(() => {
		const remaining = this.remainingSeconds();
		const minutes = Math.floor(remaining / 60);
		const seconds = Math.floor(remaining % 60);
		return `${minutes}:${seconds.toString().padStart(2, '0')}`;
	});

	constructor() {
		effect(() => {
			if (this.remainingSeconds() <= 0) {
				this.timeEnd.emit();
			}
		});
	}
}
