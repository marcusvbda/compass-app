import type { Reporter, TestCase, TestResult, TestStep } from '@playwright/test/reporter';
export default class Timing implements Reporter {
    onStepEnd(_test: TestCase, _result: TestResult, step: TestStep) {
        if (step.duration > 120 && !step.parent?.parent) {
            console.log(`STEP ${String(step.duration).padStart(6)} ${step.category} ${step.title} @${step.location?.line ?? ''}`);
        }
    }
    onTestEnd(test: TestCase, result: TestResult) {
        console.log(`TEST ${result.status} ${result.duration} ${test.titlePath().join(' > ')}`);
    }
}
