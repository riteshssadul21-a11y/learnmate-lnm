import type { PreferredLanguage } from '../types';

export type KnowledgeConceptStatus =
  | 'NOT_STARTED'
  | 'LEARNING'
  | 'NEEDS_ATTENTION'
  | 'AWAITING_VERIFICATION'
  | 'MASTERED';

export interface UiStrings {
  nav: {
    home: string;
    learn: string;
    subjects: string;
    practice: string;
    progress: string;
    settings: string;
    tools: string;
    signIn: string;
    signOut: string;
  };
  common: {
    continueLearning: string;
    startLearning: string;
    openVisualStudio: string;
    retry: string;
    cancel: string;
    save: string;
    loading: string;
    estimatedDurationNotice: string;
    authRequiredTitle: string;
    authRequiredBody: string;
  };
  home: {
    eyebrow: string;
    questionHeading: string;
    continueTitle: string;
    todaysPlanTitle: string;
    knowledgeOverviewTitle: string;
    recentActivityTitle: string;
    firstTimeTitle: string;
    firstTimeBody: string;
  };
  learn: {
    title: string;
    sessionsHeading: string;
    newSession: string;
    contextHeading: string;
    stateHeading: string;
    gapsHeading: string;
    masteredHeading: string;
    strategyHeading: string;
    visualControlsHeading: string;
    sendPlaceholder: string;
    sendButton: string;
    quickMoves: {
      explain: string;
      hint: string;
      example: string;
      askQuestion: string;
      simplify: string;
      visualize: string;
      testMe: string;
    };
  };
  subjects: {
    title: string;
    subtitle: string;
    knowledgeMapTitle: string;
    prerequisitesLabel: string;
    objectivesLabel: string;
    evidenceTitle: string;
    statuses: Record<KnowledgeConceptStatus, string>;
  };
  practice: {
    title: string;
    subtitle: string;
    submitAnswer: string;
    nextPrompt: string;
    tryAgain: string;
    verdicts: {
      CORRECT: string;
      VALID_ALTERNATIVE: string;
      INCORRECT: string;
    };
  };
  progress: {
    title: string;
    subtitle: string;
    activityPillar: string;
    diagnosticPillar: string;
    verifiedMasteryPillar: string;
    timelineTitle: string;
    transparencyNote: string;
  };
}

export const UI_STRINGS: Record<PreferredLanguage, UiStrings> = {
  en: {
    nav: {
      home: 'Home',
      learn: 'Learn',
      subjects: 'Subjects',
      practice: 'Practice',
      progress: 'Progress',
      settings: 'Account',
      tools: 'Labs',
      signIn: 'Sign In',
      signOut: 'Sign Out',
    },
    common: {
      continueLearning: 'Continue Learning',
      startLearning: 'Start Guided Session',
      openVisualStudio: 'Visual Studio',
      retry: 'Retry',
      cancel: 'Cancel',
      save: 'Save Changes',
      loading: 'Loading...',
      estimatedDurationNotice: 'Estimated duration',
      authRequiredTitle: 'Sign in to access your persistent learning record',
      authRequiredBody:
        'LearnMate ties sessions, knowledge gaps, verified mastery evidence, and practice history strictly to your authenticated Supabase account.',
    },
    home: {
      eyebrow: 'Personalized Academic Mentor',
      questionHeading: 'What should I learn next?',
      continueTitle: 'Continue Where You Stopped',
      todaysPlanTitle: "Today's Learning Plan",
      knowledgeOverviewTitle: 'Knowledge Profile Overview',
      recentActivityTitle: 'Recent Verified Activity',
      firstTimeTitle: 'Begin your verified learning record',
      firstTimeBody:
        'You have no saved study sessions yet. Pick a core Computer Science topic in Learn or run a quick diagnostic check in Practice so LearnMate can map what you already know.',
    },
    learn: {
      title: 'Socratic & Adaptive Tutoring Workspace',
      sessionsHeading: 'Saved Sessions',
      newSession: 'New Session',
      contextHeading: 'Relevant Concepts',
      stateHeading: 'Learning State',
      gapsHeading: 'Active Knowledge Gaps',
      masteredHeading: 'Mastered Concepts',
      strategyHeading: 'Teaching Strategy',
      visualControlsHeading: 'Visual Explanation',
      sendPlaceholder:
        'Explain your reasoning, ask a conceptual question, or share code to trace...',
      sendButton: 'Send',
      quickMoves: {
        explain: 'Explain concept',
        hint: 'Give a hint',
        example: 'Show an example',
        askQuestion: 'Ask me a question',
        simplify: 'Simplify explanation',
        visualize: 'Visualize this concept',
        testMe: 'Test my understanding',
      },
    },
    subjects: {
      title: 'Subject Library & Knowledge Map',
      subtitle:
        'Curriculum topics paired directly with prerequisite dependencies and evidence-backed mastery status.',
      knowledgeMapTitle: 'Prerequisite Concept Graph',
      prerequisitesLabel: 'Prerequisites',
      objectivesLabel: 'Learning Objectives',
      evidenceTitle: 'Why LearnMate Assigns This Status',
      statuses: {
        NOT_STARTED: 'NOT STARTED',
        LEARNING: 'LEARNING',
        NEEDS_ATTENTION: 'NEEDS ATTENTION',
        AWAITING_VERIFICATION: 'AWAITING VERIFICATION',
        MASTERED: 'MASTERED',
      },
    },
    practice: {
      title: 'Adaptive Practice & 3-Way Diagnostics',
      subtitle:
        'Evaluates conceptual, numerical, MCQ, reasoning, and code attempts as Correct, Valid Alternative, or Incorrect with targeted Socratic hints.',
      submitAnswer: 'Evaluate Attempt',
      nextPrompt: 'Try Another Problem',
      tryAgain: 'Revise & Retry',
      verdicts: {
        CORRECT: 'CORRECT',
        VALID_ALTERNATIVE: 'VALID ALTERNATIVE',
        INCORRECT: 'INCORRECT',
      },
    },
    progress: {
      title: 'Evidence-Separated Learning Progress',
      subtitle:
        'Separates raw study activity from diagnostic gap tracking and verified conceptual mastery — never confusing activity with genuine learning.',
      activityPillar: 'Activity Metrics',
      diagnosticPillar: 'Diagnostic Metrics',
      verifiedMasteryPillar: 'Verified Mastery Metrics',
      timelineTitle: 'Learning & Verification Timeline',
      transparencyNote:
        'Passive replies such as "OK" or "got it" never resolve a knowledge gap without concrete student explanation or correct application.',
    },
  },
  hi: {
    nav: {
      home: 'होम',
      learn: 'अध्ययन',
      subjects: 'विषय',
      practice: 'अभ्यास',
      progress: 'प्रगति',
      settings: 'खाता',
      tools: 'लैब्स',
      signIn: 'साइन इन',
      signOut: 'लॉग आउट',
    },
    common: {
      continueLearning: 'अध्ययन जारी रखें',
      startLearning: 'मार्गदर्शित सत्र शुरू करें',
      openVisualStudio: 'विज़ुअल स्टूडियो',
      retry: 'पुनः प्रयास करें',
      cancel: 'रद्द करें',
      save: 'परिवर्तन सहेजें',
      loading: 'लोड हो रहा है...',
      estimatedDurationNotice: 'अनुमानित समय',
      authRequiredTitle: 'अपना स्थायी अध्ययन रिकॉर्ड देखने के लिए साइन इन करें',
      authRequiredBody:
        'LearnMate आपके सत्र, ज्ञान अंतराल, सत्यापित महारत और अभ्यास इतिहास को आपके सुरक्षित Supabase खाते से जोड़ता है।',
    },
    home: {
      eyebrow: 'व्यक्तिगत शैक्षणिक मार्गदर्शक',
      questionHeading: 'आगे क्या सीखना चाहिए?',
      continueTitle: 'जहाँ छोड़ा था वहाँ से जारी रखें',
      todaysPlanTitle: 'आज की अध्ययन योजना',
      knowledgeOverviewTitle: 'ज्ञान प्रोफ़ाइल सारांश',
      recentActivityTitle: 'हाल की सत्यापित गतिविधि',
      firstTimeTitle: 'अपना सत्यापित अध्ययन रिकॉर्ड शुरू करें',
      firstTimeBody:
        'अभी तक कोई सहेजा गया अध्ययन सत्र नहीं है। Learn में कोई कंप्यूटर साइंस विषय चुनें या Practice में एक त्वरित प्रश्न हल करें।',
    },
    learn: {
      title: 'सुकराती और अनुकूली शिक्षण कक्ष',
      sessionsHeading: 'सहेजे गए सत्र',
      newSession: 'नया सत्र',
      contextHeading: 'संबंधित अवधारणाएँ',
      stateHeading: 'अध्ययन स्थिति',
      gapsHeading: 'सक्रिय ज्ञान अंतराल',
      masteredHeading: 'महारत हासिल अवधारणाएँ',
      strategyHeading: 'शिक्षण रणनीति',
      visualControlsHeading: 'दृश्य व्याख्या',
      sendPlaceholder:
        'अपना तर्क लिखें, कोई प्रश्न पूछें, या कोड ट्रेस करने के लिए साझा करें...',
      sendButton: 'भेजें',
      quickMoves: {
        explain: 'अवधारणा समझाएँ',
        hint: 'संकेत दें',
        example: 'उदाहरण दिखाएँ',
        askQuestion: 'मुझसे प्रश्न पूछें',
        simplify: 'सरल शब्दों में समझाएँ',
        visualize: 'चित्र द्वारा समझाएँ',
        testMe: 'मेरी समझ परखें',
      },
    },
    subjects: {
      title: 'विषय पुस्तकालय और ज्ञान मानचित्र',
      subtitle: 'आवश्यक पूर्व-अवधारणाओं और साक्ष्य-आधारित स्थिति के साथ पाठ्यक्रम विषय।',
      knowledgeMapTitle: 'पूर्व-अपेक्षित अवधारणा मानचित्र',
      prerequisitesLabel: 'पूर्व-आवश्यकताएँ',
      objectivesLabel: 'अध्ययन उद्देश्य',
      evidenceTitle: 'इस स्थिति का आधार',
      statuses: {
        NOT_STARTED: 'शुरू नहीं हुआ',
        LEARNING: 'अध्ययन जारी',
        NEEDS_ATTENTION: 'ध्यान आवश्यक',
        AWAITING_VERIFICATION: 'सत्यापन प्रतीक्षित',
        MASTERED: 'पूर्ण महारत',
      },
    },
    practice: {
      title: 'अनुकूली अभ्यास और त्रि-स्तरीय मूल्यांकन',
      subtitle:
        'तर्क को सही (Correct), वैध विकल्प (Valid Alternative), या गलत (Incorrect) के रूप में परखता है और बिना पूरा उत्तर बताए संकेत देता है।',
      submitAnswer: 'उत्तर जांचें',
      nextPrompt: 'अगला प्रश्न हल करें',
      tryAgain: 'सुधार कर पुनः प्रयास करें',
      verdicts: {
        CORRECT: 'सही उत्तर',
        VALID_ALTERNATIVE: 'वैध वैकल्पिक विधि',
        INCORRECT: 'त्रुटि / सुधार आवश्यक',
      },
    },
    progress: {
      title: 'साक्ष्य-आधारित प्रगति विश्लेषण',
      subtitle:
        'अध्ययन गतिविधि, निदानात्मक कमियों और सत्यापित महारत को अलग-अलग दिखाता है।',
      activityPillar: 'गतिविधि मापदंड',
      diagnosticPillar: 'निदानात्मक अंतराल',
      verifiedMasteryPillar: 'सत्यापित महारत',
      timelineTitle: 'अध्ययन और सत्यापन समयरेखा',
      transparencyNote:
        'केवल "ठीक है" या "समझ आ गया" कहने से कोई ज्ञान अंतराल हल नहीं माना जाता; ठोस तर्क आवश्यक है।',
    },
  },
  mr: {
    nav: {
      home: 'मुख्यपृष्ठ',
      learn: 'शिका',
      subjects: 'विषय',
      practice: 'सराव',
      progress: 'प्रगती',
      settings: 'खाते',
      tools: 'साधने',
      signIn: 'साइन इन',
      signOut: 'लॉग आउट',
    },
    common: {
      continueLearning: 'अभ्यास पुढे सुरू ठेवा',
      startLearning: 'मार्गदर्शित सत्र सुरू करा',
      openVisualStudio: 'व्हिज्युअल स्टुडिओ',
      retry: 'पुन्हा प्रयत्न करा',
      cancel: 'रद्द करा',
      save: 'बदल जतन करा',
      loading: 'लोड होत आहे...',
      estimatedDurationNotice: 'अंदाजित वेळ',
      authRequiredTitle: 'तुमची कायमस्वरूपी अध्ययन नोंद पाहण्यासाठी साइन इन करा',
      authRequiredBody:
        'LearnMate तुमची सत्रे, संकल्पनात्मक त्रुटी, पडताळलेले प्राविण्य आणि सराव नोंदी तुमच्या सुरक्षित Supabase खात्याशी जोडते.',
    },
    home: {
      eyebrow: 'वैयक्तिक शैक्षणिक मार्गदर्शक',
      questionHeading: 'पुढे काय शिकावे?',
      continueTitle: 'जिथे थांबलात तिथून पुढे चला',
      todaysPlanTitle: 'आजची अभ्यास योजना',
      knowledgeOverviewTitle: 'ज्ञान प्रोफाइल आढावा',
      recentActivityTitle: 'अलीकडील पडताळलेली कामगिरी',
      firstTimeTitle: 'तुमचा पडताळलेला अभ्यास प्रवास सुरू करा',
      firstTimeBody:
        'अद्याप कोणतेही जतन केलेले सत्र नाही. शिका विभागात विषय निवडा किंवा सराव विभागात एक प्रश्न सोडवा.',
    },
    learn: {
      title: 'सॉक्रेटिक आणि अनुकूल अध्यापन कार्यक्षेत्र',
      sessionsHeading: 'जतन केलेली सत्रे',
      newSession: 'नवीन सत्र',
      contextHeading: 'संबंधित संकल्पना',
      stateHeading: 'सध्याची स्थिती',
      gapsHeading: 'सक्रिय ज्ञान त्रुटी',
      masteredHeading: 'आत्मसात संकल्पना',
      strategyHeading: 'शिकवण्याची पद्धत',
      visualControlsHeading: 'दृश्य स्पष्टीकरण',
      sendPlaceholder:
        'तुमचे स्पष्टीकरण लिहा, संकल्पना विचारा किंवा तपासणीसाठी कोड शेअर करा...',
      sendButton: 'पाठवा',
      quickMoves: {
        explain: 'संकल्पना समजावा',
        hint: 'सूचना द्या',
        example: 'उदाहरण दाखवा',
        askQuestion: 'मला प्रश्न विचारा',
        simplify: 'सोप्या भाषेत सांगा',
        visualize: 'आकृतीने समजावा',
        testMe: 'माझी चाचणी घ्या',
      },
    },
    subjects: {
      title: 'विषय संग्रह आणि ज्ञान नकाशा',
      subtitle: 'पूर्व-अपेक्षित संकल्पना आणि पुराव्यावर आधारित प्राविण्य स्थिती.',
      knowledgeMapTitle: 'संकल्पना पूर्व-अपेक्षा साखळी',
      prerequisitesLabel: 'पूर्व-आवश्यकता',
      objectivesLabel: 'अभ्यासाची उद्दिष्टे',
      evidenceTitle: 'या स्थितीमागील पुरावा',
      statuses: {
        NOT_STARTED: 'सुरू नाही',
        LEARNING: 'शिकत आहे',
        NEEDS_ATTENTION: 'लक्ष आवश्यक',
        AWAITING_VERIFICATION: 'पडताळणी बाकी',
        MASTERED: 'पूर्ण प्राविण्य',
      },
    },
    practice: {
      title: 'अनुकूल सराव आणि त्रि-स्तरीय मूल्यांकन',
      subtitle:
        'प्रत्येक प्रयत्न बरोबर (Correct), वैध पर्याय (Valid Alternative) किंवा चुकीचा (Incorrect) म्हणून तपासते आणि अचूक मार्गदर्शन देते.',
      submitAnswer: 'उत्तर तपासा',
      nextPrompt: 'पुढील प्रश्न घ्या',
      tryAgain: 'दुरुस्त करून पुन्हा प्रयत्न करा',
      verdicts: {
        CORRECT: 'बरोबर उत्तर',
        VALID_ALTERNATIVE: 'वैध पर्यायी पद्धत',
        INCORRECT: 'दुरुस्ती आवश्यक',
      },
    },
    progress: {
      title: 'पुराव्यावर आधारित प्रगती अहवाल',
      subtitle:
        'अभ्यास क्रियाकलाप, निदान केलेल्या त्रुटी आणि पडताळलेले प्राविण्य स्वतंत्रपणे दाखवते.',
      activityPillar: 'क्रियाकलाप मोजमाप',
      diagnosticPillar: 'निदान तपशील',
      verifiedMasteryPillar: 'पडताळलेले प्राविण्य',
      timelineTitle: 'अभ्यास व पडताळणी क्रम',
      transparencyNote:
        'फक्त "समजले" किंवा "OK" म्हटल्याने कोणतीही त्रुटी सुटली असे मानले जात नाही; ठोस स्पष्टीकरण आवश्यक असते.',
    },
  },
};

export function useStrings(lang: PreferredLanguage): UiStrings {
  return UI_STRINGS[lang] || UI_STRINGS.en;
}
