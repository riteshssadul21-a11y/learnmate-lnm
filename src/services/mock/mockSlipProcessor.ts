import type { SlipUploadInput } from '../interfaces';
import type { PreferredLanguage, SlipQuestion, UploadedSlip } from '../../types';
import { UNIVERSITIES } from './mockData';

export function processMockSlipUpload(input: SlipUploadInput): UploadedSlip {
  const uni = UNIVERSITIES[input.universityId];
  const raw = (input.rawText || '').trim();
  const lines = raw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 10);

  const extractedQuestions: SlipQuestion[] =
    lines.length > 0
      ? lines.slice(0, 4).map((line, idx) => ({
          id: `sq-custom-${Date.now()}-${idx}`,
          number: idx + 1,
          prompt: line.replace(/^\d+[.)]\s*/, ''),
          subjectId: line.toLowerCase().includes('sql') || line.toLowerCase().includes('normal') ? 'dbms' : line.toLowerCase().includes('deadlock') || line.toLowerCase().includes('schedul') ? 'os' : 'dsa',
          subjectName:
            line.toLowerCase().includes('sql') || line.toLowerCase().includes('normal')
              ? 'Database Management Systems'
              : line.toLowerCase().includes('deadlock') || line.toLowerCase().includes('schedul')
              ? 'Operating Systems'
              : 'Data Structures & Algorithms',
          topicName: 'Extracted Assignment Topic',
          prerequisites: ['Core Concept Fundamentals', 'Edge Case Analysis'],
          difficulty: idx === 0 ? 'Easy' : idx === 1 ? 'Medium' : 'Hard',
          syllabusMatch: true,
          status: 'unattempted',
          hintsUsed: 0,
          vivaQuestions: [
            {
              id: `vq-custom-${Date.now()}-${idx}`,
              question: 'Explain the time/space trade-off or core invariant behind your solution to this slip question.',
              expectedPoints: ['complexity', 'invariant', 'edge case'],
            },
          ],
          transferQuestion: {
            prompt: 'Transfer Test: How would your solution change if input size grows 100x or constraints become strict?',
            solved: false,
          },
        }))
      : [
          {
            id: `sq-ocr-${Date.now()}-1`,
            number: 1,
            prompt:
              'Implement Stack using Two Queues and analyze whether Push or Pop should be O(n) for a read-heavy workload.',
            subjectId: 'dsa',
            subjectName: 'Data Structures & Algorithms',
            topicName: 'Stacks, Queues & Amortized Complexity',
            prerequisites: ['FIFO vs LIFO', 'Queue Operations'],
            difficulty: 'Medium',
            syllabusMatch: true,
            status: 'unattempted',
            hintsUsed: 0,
            vivaQuestions: [
              {
                id: `vq-ocr-${Date.now()}-1`,
                question: 'Why do we need a second queue or rotation step to simulate LIFO using FIFO?',
                expectedPoints: ['FIFO removes oldest', 'LIFO needs newest first', 'rotate n-1 elements'],
              },
            ],
            transferQuestion: {
              prompt: 'Transfer Test: Can you simulate a Stack using ONLY ONE Queue? Describe the push step.',
              solved: false,
            },
          },
          {
            id: `sq-ocr-${Date.now()}-2`,
            number: 2,
            prompt:
              'Given a schedule of 4 processes with Arrival Time and Burst Time, compute Average Waiting Time under Preemptive SJF (SRTF).',
            subjectId: 'os',
            subjectName: 'Operating Systems',
            topicName: 'CPU Scheduling (SJF / RR)',
            prerequisites: ['Gantt Chart Tracing', 'Turnaround = CT - AT', 'Waiting = TAT - BT'],
            difficulty: 'Medium',
            syllabusMatch: true,
            status: 'unattempted',
            hintsUsed: 0,
            vivaQuestions: [
              {
                id: `vq-ocr-${Date.now()}-2`,
                question: 'Why can SJF/SRTF cause starvation for long CPU-burst processes, and how does Aging fix it?',
                expectedPoints: ['short jobs keep arriving', 'priority increases with wait time'],
              },
            ],
            transferQuestion: {
              prompt: 'Transfer Test: When does SRTF produce the exact same Gantt chart as non-preemptive SJF?',
              solved: false,
            },
          },
        ];

  return {
    id: `slip-${Date.now()}`,
    title: input.fileName.replace(/\.[^.]+$/, '') || 'Uploaded Practical Slip',
    fileName: input.fileName,
    fileType: input.fileType,
    uploadedAt: new Date().toISOString().slice(0, 10),
    universityTag: `${uni.shortName} • B.Tech CSE`,
    mode: input.mode,
    extractionConfidence: raw ? 98 : 91,
    isSampleData: !raw,
    questions: extractedQuestions,
  };
}

export function evaluateMockSlipAttempt(
  question: SlipQuestion,
  attempt: string,
  language: PreferredLanguage
): {
  question: SlipQuestion;
  feedback: string;
  hint?: string;
  misconception?: string;
} {
  const lower = attempt.toLowerCase();
  const isTooShort = attempt.trim().length < 15;

  if (isTooShort) {
    return {
      question: {
        ...question,
        studentAttempt: attempt,
        status: 'in_progress',
        lastEvaluation: 'incorrect',
        hintsUsed: question.hintsUsed + 1,
      },
      feedback:
        language === 'mr'
          ? 'तुमचा प्रयत्न खूपच छोटा आहे. आधी तुमची मुख्य idea किंवा pseudocode २–३ ओळींत लिहा.'
          : 'Your attempt is too brief to diagnose your reasoning. Write your core logic or 2–3 lines of pseudocode first so Cognify can pinpoint misconceptions.',
      hint: `Prerequisite check: review ${question.prerequisites.join(', ')}.`,
    };
  }

  // Check for classic bugs
  if (lower.includes('count(*)') || lower.includes('return mid;') || lower.includes('while (low < high)')) {
    const misconception = lower.includes('count(*)')
      ? '`COUNT(*)` counts NULL-padded rows as 1 instead of 0. Use `COUNT(child_id)`.'
      : 'Returning immediately on `arr[mid] == target` stops at an arbitrary duplicate instead of continuing left (`high = mid - 1`) to find the FIRST occurrence.';
    return {
      question: {
        ...question,
        studentAttempt: attempt,
        status: 'in_progress',
        lastEvaluation: 'incorrect',
        misconceptionFound: misconception,
        hintsUsed: question.hintsUsed + 1,
      },
      feedback: `**Misconception Diagnosed:** ${misconception}\n\nAdjust just that line and retry — do not erase your valid outer structure!`,
      hint: 'Keep track of `ans = mid` when matched, then shrink the search range to look for an earlier index.',
      misconception,
    };
  }

  if (lower.includes('linear') || lower.includes('nested') || lower.includes('brute')) {
    return {
      question: {
        ...question,
        studentAttempt: attempt,
        status: 'needs_transfer',
        lastEvaluation: 'valid_suboptimal',
      },
      feedback:
        '**Three-Way Evaluation: Valid but Suboptimal.** Your logic solves the problem cleanly, which shows you understand the goal! Now check the practical slip constraint: can you optimize it from linear/quadratic time down to the expected complexity before the viva check?',
      hint: 'Check if sorted order, hashing, or single-pass state tracking removes the inner scan.',
    };
  }

  return {
    question: {
      ...question,
      studentAttempt: attempt,
      status: 'needs_transfer',
      lastEvaluation: 'optimal',
      misconceptionFound: undefined,
    },
    feedback:
      '**Optimal Attempt Diagnosed!** Your reasoning covers both the core invariant and edge cases. Complete the **Short Viva Check** and **Unseen Transfer Test** below to lock in verified mastery (Slip Mode ensures you don’t just copy-paste!).',
  };
}
