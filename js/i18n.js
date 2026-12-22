/**
 * i18n — Simple key-based translation
 */
window.I18N = {
    ko: {
        'nav.group.company': '회사', 'nav.group.business': '사업', 'nav.group.shqe': '안전·인증', 'nav.group.connect': '채용·문의',
        'nav.about': '회사소개', 'nav.why': '관리 역량', 'nav.fleet': '선대현황', 'nav.services': '주요 서비스',
        'nav.esg': '환경·사회·지배구조', 'nav.safety': '안전관리', 'nav.careers': '해상직원 채용정보', 'nav.application': '해상직원 입사지원서', 'nav.contact': '문의', 'nav.directions': '오시는 길',
        // 화면 낭독기용 이름 (data-i18n-label)
        'label.home': 'SAMJOO SM CO., LTD. / DORIKO LIMITED, 첫 화면', 'label.skip': '본문 바로가기', 'label.menu.main': '주 메뉴', 'label.menu': '메뉴', 'label.lang': '언어 변경 KO / EN', 'label.policies': '회사 방침 목차', 'label.top': '맨 위로',
        // 창 제목·검색 설명 ({n} = 관리 선박 수)
        'meta.title': '삼주에스엠·도리코 선박관리 | SAMJOO SM·DORIKO Ship Management',
        'meta.desc': '삼주에스엠·도리코(SAMJOO SM·DORIKO). 자동차운반선·벌크선 {n}척 관리. 기술관리·선원관리·안전품질관리·신조선 감리. 서울 본사·부산사무소. Ship management company in Seoul and Busan, Korea.',
        'nav.ceo': '대표이사 인사말', 'nav.org': '조직도', 'nav.history': '연혁', 'nav.cert': '규약 준수 및 인증', 'nav.commitment': '운영 관리 체계',
        'nav.policy': '회사 방침',

        'why.eyebrow': 'Core Strengths', 'why.title': '관리 역량',
        'why.lead': '실적과 증서로 입증',
        'why.1': '안전운항(Safety)', 'why.1d': '선종별 위험 관리, 정기 방선점검',
        'why.2': '기술관리(Technical)', 'why.2d': '정비·입거 수리·선박 개조, 화재·침수 선박 복원',
        'why.3': '선원관리(Crew)', 'why.3d': '채용·교육·배승·급여·의료 지원',
        'why.4': '품질경영(Quality)', 'why.4d': '품질·환경·안전보건 통합 관리',

        'commit.eyebrow': 'Operational Framework', 'commit.title': '운영 관리 체계',
        'commit.lead': '선박 보고부터 육상 조치까지',
        'commit.s1': '안전관리 체계', 'commit.s1d': 'ISM Code 기반 선박·육상 안전관리',
        'commit.s2': '비상 대응', 'commit.s2d': '비상 연락 체계, 비상대책위원회 운영',
        'commit.s3': '리스크 관리', 'commit.s4': '안전관리책임자', 'commit.s4d': '선박과 최고경영진 직접 연결', 'commit.s3d': '위험성평가(RA)·Near Miss·변경관리(MOC)',

        'owners.title': '선주사', 'owners.lead': '관리 선박의 선주사',

        'nb.title': '신조 벌크선 3척 건조 중',
        'nb.desc': '건조 초기부터 감리·기술관리 직접 수행',
        'nb.k1': '선종', 'nb.k2': '척수', 'nb.k3': '관리', 'nb.k4': '인도 예정', 'nb.k5': '선명',
        'nb.v2': '3척', 'nb.v3': '신조선 감리', 'nb.v4': '2027년',

        'safety.eyebrow': 'Safety Management', 'safety.title': '안전관리',
        'safety.lead': '국제 기준과 내부 절차 기반',
        'safety.s1': 'ISM 안전관리',
        'safety.s1d': '보고·점검·시정조치, 정기 방선점검, 연례 합동 비상훈련',
        'safety.s2': '안전보건 법규 대응',
        'safety.s2d': '중대재해처벌법(SAPA) 의무사항 점검, 재해 예방',
        'safety.s3': '교육훈련',
        'safety.s3d': 'STCW 교육·증서 확인, 레이더·ARPA·ECDIS 교육',
        'safety.flow.title': 'ISM 안전관리 사이클',
        'safety.flow.1': '점검', 'safety.flow.1d': '선박·육상 리스크 점검',
        'safety.flow.2': '보고', 'safety.flow.2d': '비상·결함·Near Miss 보고',
        'safety.flow.3': '시정', 'safety.flow.3d': '시정·예방 조치',
        'safety.flow.4': '개선', 'safety.flow.4d': '관리 체계 개선',

        'hero.eyebrow': 'SHIP MANAGEMENT · SEOUL · BUSAN',
        'hero.line1': '운항으로 증명하는', 'hero.line2': '책임 있는 선박관리',
        'hero.btn1': '선대현황', 'hero.btn2': '문의',
        // 하는 일 네 가지: 첫 화면과 주요 서비스 안내줄 (척수·인도 연도는 data/fleet.json, 연혁과 맞춤)
        'svc.technical': '기술관리', 'svc.technical.d': '정비 · 선급 검사 · 입거 수리',
        'svc.crew': '선원관리', 'svc.crew.d': '채용 · 교육 · 배승',
        'svc.shqe': '안전품질관리', 'svc.shqe.d': 'ISM · ISPS · MLC · ISO',
        'svc.newbuilding': '신조선 감리', 'svc.newbuilding.d': '벌크선 3척 · 2027년 인도',

        'about.eyebrow': 'About', 'about.title': '회사소개',
        'about.lead': '도리코 자동차운반선 · 삼주에스엠 벌크선',
        'about.mission': '미션', 'about.vision': '비전',
        'about.m1': '안정된 선박관리', 'about.m2': '존경받는 회사', 'about.m3': '장수하는 기업',
        'about.v1': '직원 인화', 'about.v2': '투명·정직한 경영', 'about.v3': '고객 신뢰 구축',
        'about.quote.line1': '선박관리의 본질은 안전\u2060·기술\u2060·선원\u2060·품질입니다.',
        'about.quote.by': 'SAMJOO SM CO., LTD. / DORIKO LIMITED',

        'ceo.eyebrow': 'CEO Message', 'ceo.title': '대표이사 인사말',
        'ceo.lead': '운영 방향과 약속',
        'ceo.more': '인사말 전문',

        'fleet.eyebrow': 'Fleet', 'fleet.title': '선대현황',
        'fleet.lead': '자동차운반선(PCC·PCTC) · 벌크선', 'fleet.list': '관리 선박 목록',
        'fleet.note': 'PCC·PCTC 자동차운반선 · DWT 재화중량톤수 · DNV·KR·NK 선급',

        'stage.label': '관리 선박 항해 화면', 'stage.pick': '선박 선택', 'stage.prev': '이전 선박', 'stage.next': '다음 선박',
        'stage.bulk': '벌크선', 'stage.car': '자동차운반선',
        'stage.pause': '선대 화면 일시정지', 'stage.play': '선대 화면 재생',
        'stage.angle': '화면 각도', 'stage.bow': '선수', 'stage.beam': '측면', 'stage.stern': '선미', 'stage.above': '상공', 'stage.close': '근접',
        'stage.front': '정면', 'stage.astern': '선미', 'stage.top': '상공', 'stage.bridge': '브리지',

        'v.name': '선명', 'v.owner': '선주사', 'v.type': '선종', 'v.flag': '기국',
        'v.dwt': 'DWT', 'v.built': '건조 연월', 'v.class': '선급',

        'services.eyebrow': 'Services', 'services.title': '주요 서비스',
        'services.lead': '기술 · 선원 · 안전품질 · 신조선',

        'esg.eyebrow': 'ESG', 'esg.title': '환경·사회·지배구조',
        'esg.lead': '오염방지 · 선원 인권 · 윤리경영',
        'esg.env': '환경관리(E)', 'esg.soc': '사회적 책임(S)', 'esg.gov': '투명한 경영(G)',
        'esg.env.desc': '해양오염 Zero 목표, MARPOL 준수',
        'esg.soc.desc': '고충처리, 정신건강 관리, 괴롭힘 예방',
        'esg.gov.desc': '내부심사, 경영검토',
        'esg.e.m1': '오염방지', 'esg.e.m2': '에너지효율 관리', 'esg.e.m3': '탄소집약도 관리',
        'esg.s.m1': '선원 복지', 'esg.s.m2': '교육 기준', 'esg.s.m3': '선내 인터넷',
        'esg.g.m2': '내부심사', 'esg.g.m3': '윤리경영 방침',

        'org.eyebrow': 'Organization', 'org.title': '조직도',
        'org.lead': '서울 본사 · 부산사무소',
        'hist.eyebrow': 'History', 'hist.title': '연혁',
        'hist.lead': '2000년 이후',
        'cert.eyebrow': 'Compliance & Certifications', 'cert.title': '규약 준수 및 인증',
        'cert.lead': 'ISM Code DOC · ISO 9001·14001·45001',
        'policy.eyebrow': 'Corporate Policies', 'policy.title': '회사 방침',
        'policy.lead': '주 매뉴얼 MM-00 수록 · 육상·선박 전 조직 적용',
        'policy.print': '방침 인쇄 / PDF 저장',
        'pol.meta.doc': '주 매뉴얼 Main Manual',
        'pol.meta.date': '시행일자 Enforced',
        'pol.meta.scope': '적용범위 Scope',
        'pol.meta.scope.v': '육상·선박 전 조직',
        'pol.meta.std': '적용표준 Standards',
        'pol.toc.shqe': '안전·보건·품질 및 환경보호 방침',
        'pol.toc.ethics': '윤리경영 방침',
        'pol.toc.drug': '마약 및 알코올 통제 방침',
        'careers.eyebrow': 'Crew Recruitment', 'careers.title': '해상직원 채용정보',
        'careers.lead': '채용 공고 · 입사지원서',
        'careers.portal.badge': '채용 중',
        'careers.portal.viewBtn': '현재 채용 공고',
        'careers.seanet.title': 'Seanet',
        'careers.seanet.sub': '삼주에스엠 수시모집 공고',
        'careers.koswec.badge': '구인 목록', 'careers.koswec.btn': '해상직 구인 목록',
        'careers.koswec.title': '한국선원복지고용센터',
        'careers.koswec.sub': 'KOSWEC · 선원 복지·고용 기관',

        'contact.eyebrow': 'Contact', 'contact.title': '문의',
        'contact.lane.owner': '채용 문의',
        'contact.lead': '이메일',
        'application.kicker': '해상직원 지원 양식',
        'application.title': '해상직원 입사지원서',
        'application.desc': '작성 후 승선경력증명서와 함께 이메일 제출. 전형: 서류, 면담, 선내 공용어, 신체검사',
        'application.download': '입사지원서 다운로드',
        'contact.gmail': '새 메일 작성', 'contact.outlook': '새 메일 작성', 'contact.naver': '새 메일 작성',
        'contact.subject.default': '[채용 문의] SAMJOO SM / DORIKO',
        'contact.body.default': 'SAMJOO SM CO., LTD. / DORIKO LIMITED 담당자님께\n\n안녕하십니까.\n\n[문의 내용 기재]\n\n감사합니다.',

        'directions.eyebrow': 'Directions', 'directions.title': '오시는 길',
        'directions.lead': '서울 본사 · 부산사무소',
        'directions.openMap': 'Google 지도',
        'directions.route': '네이버 지도',

        'footer.desc': '자동차운반선·벌크선 선박관리 · 신조선 감리',
        'footer.menu': '주요 메뉴', 'footer.company': '회사정보', 'footer.contact': '연락처'
    },
    en: {
        'nav.group.company': 'Company', 'nav.group.business': 'Business', 'nav.group.shqe': 'Safety · Compliance', 'nav.group.connect': 'Careers · Contact',
        'nav.about': 'About Us', 'nav.why': 'Core Strengths', 'nav.fleet': 'Our Fleet', 'nav.services': 'Our Services',
        'nav.esg': 'Environmental · Social · Governance', 'nav.safety': 'Safety Management', 'nav.careers': 'Crew Recruitment', 'nav.application': 'Crew Application Form', 'nav.contact': 'Contact', 'nav.directions': 'Directions',
        'label.home': 'SAMJOO SM CO., LTD. / DORIKO LIMITED, home', 'label.skip': 'Skip to content', 'label.menu.main': 'Main menu', 'label.menu': 'Menu', 'label.lang': 'Change language KO / EN', 'label.policies': 'Company policy contents', 'label.top': 'Back to top',
        'meta.title': 'SAMJOO SM·DORIKO Ship Management | Seoul · Busan, Korea',
        'meta.desc': 'SAMJOO SM CO., LTD. and DORIKO LIMITED. {n} car carriers and bulk carriers under management. Technical management, crew management, safety & quality and newbuilding supervision. Seoul Headquarters and Busan Office, Korea.',
        'nav.ceo': 'CEO Message', 'nav.org': 'Organization', 'nav.history': 'History', 'nav.cert': 'Compliance & Certifications', 'nav.commitment': 'Operational Framework',
        'nav.policy': 'Corporate Policies',

        'why.eyebrow': '관리 역량', 'why.title': 'Core Strengths',
        'why.lead': 'Backed by records and certificates',
        'why.1': 'Safe Operation', 'why.1d': 'Risk control by ship type, regular ship visits',
        'why.2': 'Technical Management', 'why.2d': 'Maintenance, dry docking, conversion and damage repair',
        'why.3': 'Crew Management', 'why.3d': 'Recruitment, training, crewing, payroll and medical support',
        'why.4': 'Quality Management', 'why.4d': 'Quality, environment, and health and safety in one system',

        'commit.eyebrow': '운영 관리 체계', 'commit.title': 'Operational Framework',
        'commit.lead': 'From the ship’s report to action ashore',
        'commit.s1': 'Safety Management System', 'commit.s1d': 'Ship and shore safety management under the ISM Code',
        'commit.s2': 'Emergency Response', 'commit.s2d': 'Emergency contact system and Emergency Control Committee',
        'commit.s3': 'Risk Management', 'commit.s4': 'Designated Person', 'commit.s4d': 'Direct link between the ships and top management', 'commit.s3d': 'Risk assessment (RA), Near Miss, management of change (MOC)',

        'owners.title': 'Shipowners', 'owners.lead': 'Owners of the vessels under our management',

        'nb.title': 'Three Bulk Carriers under Construction',
        'nb.desc': 'Supervision and technical management from an early stage',
        'nb.k1': 'Type', 'nb.k2': 'Number', 'nb.k3': 'Our role', 'nb.k4': 'Planned delivery', 'nb.k5': 'Vessel names',
        'nb.v2': '3 vessels', 'nb.v3': 'Newbuilding supervision', 'nb.v4': '2027',

        'safety.eyebrow': '안전 관리', 'safety.title': 'Safety Management',
        'safety.lead': 'International standards and company procedures',
        'safety.s1': 'ISM Safety Management',
        'safety.s1d': 'Reports, checks and corrective actions, ship visits, yearly joint emergency drills',
        'safety.s2': 'Safety & Health Compliance',
        'safety.s2d': 'Serious Accidents Punishment Act (SAPA) duties, incident prevention',
        'safety.s3': 'Training',
        'safety.s3d': 'STCW training and certificate checks; radar, ARPA and ECDIS courses',
        'safety.flow.title': 'ISM Safety Management Cycle',
        'safety.flow.1': 'Check', 'safety.flow.1d': 'Ship and shore risk checks',
        'safety.flow.2': 'Report', 'safety.flow.2d': 'Emergency, deficiency and Near Miss reporting',
        'safety.flow.3': 'Correct', 'safety.flow.3d': 'Corrective and preventive actions',
        'safety.flow.4': 'Improve', 'safety.flow.4d': 'System improvement',

        'hero.eyebrow': 'SHIP MANAGEMENT · SEOUL · BUSAN',
        'hero.line1': 'Responsible Ship Management,', 'hero.line2': 'Proven by Operation',
        'hero.btn1': 'Our Fleet', 'hero.btn2': 'Contact',
        'svc.technical': 'Technical', 'svc.technical.d': 'Maintenance · Class · Dry docking',
        'svc.crew': 'Crew', 'svc.crew.d': 'Recruitment · Training · Crewing',
        'svc.shqe': 'Safety & Quality', 'svc.shqe.d': 'ISM · ISPS · MLC · ISO',
        'svc.newbuilding': 'Newbuilding', 'svc.newbuilding.d': '3 bulk carriers · 2027',

        'about.eyebrow': '회사소개', 'about.title': 'About Us',
        'about.lead': 'Car carriers: DORIKO · Bulk carriers: SAMJOO SM',
        'about.mission': 'Mission', 'about.vision': 'Vision',
        'about.m1': 'Reliable Ship Management', 'about.m2': 'Respected Company', 'about.m3': 'Enduring Company',
        'about.v1': 'Team Harmony', 'about.v2': 'Transparent & Honest Management', 'about.v3': 'Client Trust',
        'about.quote.line1': 'Ship management rests on four fundamentals: safety, technical management, crew and quality.',
        'about.quote.by': 'SAMJOO SM CO., LTD. / DORIKO LIMITED',

        'ceo.eyebrow': '대표이사 인사말', 'ceo.title': 'CEO Message',
        'ceo.lead': 'Direction and commitment',
        'ceo.more': 'Full message',

        'fleet.eyebrow': '선대현황', 'fleet.title': 'Our Fleet',
        'fleet.lead': 'Car carriers (PCC, PCTC) · Bulk carriers', 'fleet.list': 'Managed Vessels',
        'fleet.note': 'PCC, PCTC: car carriers · DWT: deadweight tonnage · DNV, KR, NK: classification societies',

        'stage.label': 'Managed vessels under way', 'stage.pick': 'Choose a vessel', 'stage.prev': 'Previous vessel', 'stage.next': 'Next vessel',
        'stage.bulk': 'Bulk carrier', 'stage.car': 'Car carrier',
        'stage.pause': 'Pause fleet view', 'stage.play': 'Play fleet view',
        'stage.angle': 'View angle', 'stage.bow': 'Bow', 'stage.beam': 'Beam', 'stage.stern': 'Stern', 'stage.above': 'Aerial', 'stage.close': 'Close-up',
        'stage.front': 'Head-on', 'stage.astern': 'Stern', 'stage.top': 'Aerial', 'stage.bridge': 'Bridge',

        'v.name': 'Vessel', 'v.owner': 'Owner', 'v.type': 'Type', 'v.flag': 'Flag',
        'v.dwt': 'DWT', 'v.built': 'Built', 'v.class': 'Class',

        'services.eyebrow': '주요 서비스', 'services.title': 'Our Services',
        'services.lead': 'Technical · Crew · Safety & Quality · Newbuilding',

        'esg.eyebrow': '환경·사회·지배구조', 'esg.title': 'Environmental · Social · Governance',
        'esg.lead': 'Pollution prevention · Seafarers’ rights · Ethics',
        'esg.env': 'Environment (E)', 'esg.soc': 'Social Responsibility (S)', 'esg.gov': 'Governance (G)',
        'esg.env.desc': 'Zero spill target, MARPOL compliance',
        'esg.soc.desc': 'Complaint handling, mental health care, harassment prevention',
        'esg.gov.desc': 'Internal audits, management reviews',
        'esg.e.m1': 'Pollution prevention', 'esg.e.m2': 'Energy efficiency', 'esg.e.m3': 'Carbon intensity',
        'esg.s.m1': 'Crew welfare', 'esg.s.m2': 'Training standards', 'esg.s.m3': 'Internet on board',
        'esg.g.m2': 'Internal audits', 'esg.g.m3': 'Ethical management policy',

        'org.eyebrow': '조직도', 'org.title': 'Organization',
        'org.lead': 'Seoul Headquarters · Busan Office',
        'hist.eyebrow': '연혁', 'hist.title': 'History',
        'hist.lead': 'Since 2000',
        'cert.eyebrow': '규약 준수 및 인증', 'cert.title': 'Compliance & Certifications',
        'cert.lead': 'ISM Code DOC · ISO 9001, 14001, 45001',
        'policy.eyebrow': '회사 방침', 'policy.title': 'Corporate Policies',
        'policy.lead': 'Main Manual MM-00 · Applied shore-wide and shipboard',
        'policy.print': 'Print / Save as PDF',
        'pol.meta.doc': 'Main Manual',
        'pol.meta.date': 'Enforced Date',
        'pol.meta.scope': 'Scope',
        'pol.meta.scope.v': 'Shore & ship, all levels',
        'pol.meta.std': 'Standards',
        'pol.toc.shqe': 'SHQE Policy of Company',
        'pol.toc.ethics': 'Corporate Policy of Ethical Management',
        'pol.toc.drug': 'Drug & Alcohol Control Policy',
        'careers.eyebrow': '해상직원 채용', 'careers.title': 'Crew Recruitment',
        'careers.lead': 'Job openings · Application form',
        'careers.portal.badge': 'Hiring',
        'careers.portal.viewBtn': 'Current openings',
        'careers.seanet.title': 'Seanet',
        'careers.seanet.sub': 'SAMJOO SM open vacancies',
        'careers.koswec.badge': 'Job list', 'careers.koswec.btn': 'Sea-going vacancies',
        'careers.koswec.title': 'KOSWEC',
        'careers.koswec.sub': 'Korea Seafarer’s Welfare & Employment Center',

        'contact.lane.owner': 'Recruitment Inquiries',
        'contact.eyebrow': '문의', 'contact.title': 'Contact',
        'contact.lead': 'E-mail',
        'application.kicker': 'Application file',
        'application.title': 'Crew Application Form',
        'application.desc': 'In Korean. Send it by e-mail with your sea service record. Steps: documents, interview, working language, medical',
        'application.download': 'Download application form',
        'contact.gmail': 'New message', 'contact.outlook': 'New message', 'contact.naver': 'New message',
        'contact.subject.default': '[Recruitment Inquiry] SAMJOO SM / DORIKO',
        'contact.body.default': 'Dear SAMJOO SM CO., LTD. / DORIKO LIMITED Team,\n\n[Please type your inquiry here]\n\nBest regards,',

        'directions.eyebrow': '오시는 길', 'directions.title': 'Directions',
        'directions.lead': 'Seoul Headquarters · Busan Office',
        'directions.openMap': 'Google Maps',
        'directions.route': 'NAVER Map',

        'footer.desc': 'Ship management for car carriers and bulk carriers · Newbuilding supervision',
        'footer.menu': 'Menu', 'footer.company': 'Company', 'footer.contact': 'Contact'
    }
};

// HTML escape + 브랜드명 nowrap 래핑 (한글 줄에서 영문 브랜드 사이 끊김 방지)
window._escAndProtectBrand = function (s) {
    var esc = String(s).replace(/[&<>"']/g, function (c) {
        return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
    return esc.replace(/SAMJOO SM CO\., LTD\.|SAMJOO MARITIME|SAMJOO SM(?!\w)|DORIKO LIMITED|DORIKO LTD\.?|\bISO\s+(?:9001|14001|45001)(?::\d{4})?\b|ISM Code|ISPS Code|STCW \/ MLC|MM-00(?: Rev\. \d+\.\d+)?|\d{4}년 \d{1,2}월|취득 예정|설치 완료|개정·시행|준비 중/g,
        '<span class="nowrap">$&</span>');
};

window.applyI18n = function (lang) {
    var dict = window.I18N[lang] || window.I18N.ko;
    document.documentElement.lang = lang;
    document.body.classList.toggle('lang-en', lang === 'en');
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
        var key = el.getAttribute('data-i18n');
        if (dict[key] === undefined) return;
        var val = dict[key];
        el.innerHTML = window._escAndProtectBrand(val);
    });
    document.querySelectorAll('[data-i18n-label]').forEach(function (el) {
        var label = dict[el.getAttribute('data-i18n-label')];
        if (label) el.setAttribute('aria-label', label);
    });
    document.title = dict['meta.title'];
};
