import{b as oe,d as ue,e as me,g as xe,i as Ce,j as C,k as we}from"./chunk-TFM27S7P.js";import{h as Te,i as Se}from"./chunk-TDG2JLT5.js";import{Bb as q,Fa as Y,Ga as h,Ha as b,Hc as he,K as j,L,La as y,Lc as be,Ma as a,Mb as N,Mc as ye,N as $,Na as o,Nb as de,Nc as ve,Oa as ee,Ob as k,Oc as X,P as m,Pa as D,Pc as Ee,Qa as A,Qb as ce,Ra as M,Sa as I,Sb as p,T as g,Tb as le,U as f,Ua as v,Va as c,Vb as E,Wb as pe,Z,_ as W,ba as _,ca as G,db as B,dc as ge,eb as ne,fb as te,ga as H,gb as d,hb as re,ka as u,kc as fe,mc as _e,oa as K,t as U,tb as l,ua as w,va as J,wb as ie,xb as se,zb as ae}from"./chunk-4GV4SO5L.js";import{d as z}from"./chunk-DKP6XQYP.js";var Q=class i{store=m(ge);router=m(ue);_mode=_("exam");mode=this._mode.asReadonly();categoryId=_(void 0);questions=_([]);finished=!1;_loaded=_(!1);loaded=this._loaded.asReadonly();_loadError=_(!1);loadError=this._loadError.asReadonly();runId=0;_currentQuestionIndex=_(0);currentQuestionIndex=this._currentQuestionIndex.asReadonly();_answers=_([]);answers=this._answers.asReadonly();isExam=l(()=>ce(this._mode()));questionsCount=l(()=>this.questions().length);currentQuestion=l(()=>this.questions()[this._currentQuestionIndex()]??null);currentAnswer=l(()=>this._answers()[this._currentQuestionIndex()]??null);setAnswer(n){let e=this.currentQuestion(),t=this._currentQuestionIndex();if(!(this.finished||!e||p(this._answers()[t]))){if(this._answers.update(r=>{let s=[...r];return s[t]={questionId:e.id,categoryId:e.category,answerIndex:n,isCorrect:e.answer===n},s}),this.isExam()&&le(this._answers())>k){this.finishTest();return}this.saveProgress()}}nextQuestion(){if(this.finished)return;let n=this.answers(),e=this.currentQuestionIndex(),t=n.findIndex((s,x)=>x>e&&!p(s));if(t!==-1){this.updateCurrentQuestionIndex(t);return}let r=n.findIndex(s=>!p(s));if(r!==-1){this.updateCurrentQuestionIndex(r);return}this.finishTest()}updateCurrentQuestionIndex(n){this._currentQuestionIndex.set(n),this.saveProgress()}startTest(n,e){this._mode.set(n),this.categoryId.set(e),this.finished=!1,this._loaded.set(!1),this._loadError.set(!1),this.questions.set([]),this._answers.set([]),this._currentQuestionIndex.set(0);let t=++this.runId;this.store.dispatch(new Ce.Load).subscribe({next:()=>{if(t!==this.runId)return;if(this.questionsMissing(e)){this._loadError.set(!0);return}if(this.restoreProgress()){this._loaded.set(!0);return}let r=this.selectQuestions(n,e);this._answers.set(Array.from({length:r.length},()=>({}))),this.questions.set(r),this._loaded.set(!0)},error:()=>{t===this.runId&&this._loadError.set(!0)}})}finishTest(){if(this.finished)return;this.finished=!0;let n=this.getTestData();if(!n.questions.length){this.router.navigateByUrl(this._mode()==="learning"?"/category-list":"/");return}this.store.dispatch(new fe.Save(n)).subscribe(()=>{this.clearProgress(),this.router.navigateByUrl(`/result/${n.id}`)})}getTestData(){let n=this.questions(),e=this.answers();if(!this.isExam()){let t=e.map((r,s)=>p(r)?s:-1).filter(r=>r!==-1);n=t.map(r=>n[r]),e=t.map(r=>e[r])}return n=n.map(x=>{var T=x,{explanation:t,rules:r}=T,s=z(T,["explanation","rules"]);return s}),{id:new Date().getTime(),mode:this._mode(),categoryId:this.categoryId(),questions:n,answers:e}}get progressCategoryId(){return this._mode()==="learning"?this.categoryId():void 0}saveProgress(){let n=this.progressCategoryId;if(this.finished||n===void 0||!this._loaded()||!this._answers().some(p))return;let e={categoryId:n,questionIds:this.questions().map(t=>t.id),answers:this._answers(),currentQuestionIndex:this._currentQuestionIndex(),updatedAt:Date.now()};this.store.dispatch(new X.Save(e))}clearProgress(){let n=this.progressCategoryId;n!==void 0&&this.store.dispatch(new X.Clear(n))}restoreProgress(){let n=this.progressCategoryId;if(n===void 0)return!1;let e=this.store.selectSnapshot(Ee.getByCategory(n));if(!e)return!1;let t=this.store.selectSnapshot(C.getByCategory(n)),r=new Map(t.map(S=>[S.id,S])),s=[],x=[],T=0;e.questionIds.forEach((S,O)=>{let F=r.get(S);F&&(O<=e.currentQuestionIndex&&(T=s.length),s.push(F),x.push(e.answers[O]??{}),r.delete(S))});let R=E([...r.values()]);return s.push(...R),x.push(...R.map(()=>({}))),x.some(p)?(this.questions.set(s),this._answers.set(x),this._currentQuestionIndex.set(T),!0):!1}questionsMissing(n){return(n===void 0?this.store.selectSnapshot(C.getAll):this.store.selectSnapshot(C.getByCategory(n))).length===0}selectQuestions(n,e){let t=()=>e===void 0?[]:this.store.selectSnapshot(C.getByCategory(e));switch(n){case"exam":return E(this.store.selectSnapshot(C.getAll)).slice(0,N);case"categoryExam":return E(t()).slice(0,N);case"learning":return E(t());case"mistakes":{let r=this.store.selectSnapshot(_e.getMistakes);return E(this.store.selectSnapshot(C.getByRefs(r)))}}}static \u0275fac=function(e){return new(e||i)};static \u0275prov=j({token:i,factory:i.\u0275fac,providedIn:"root"})};function ke(i,n){i&1&&M(0,"div",2)}var Qe=new $("MAT_PROGRESS_BAR_DEFAULT_OPTIONS");var Ie=(()=>{class i{_elementRef=m(H);_ngZone=m(W);_changeDetectorRef=m(ae);_renderer=m(K);_cleanupTransitionEnd;constructor(){let e=he(),t=m(Qe,{optional:!0});this._isNoopAnimation=e==="di-disabled",e==="reduced-motion"&&this._elementRef.nativeElement.classList.add("mat-progress-bar-reduced-motion"),t&&(t.color&&(this.color=this._defaultColor=t.color),this.mode=t.mode||this.mode)}_isNoopAnimation;get color(){return this._color||this._defaultColor}set color(e){this._color=e}_color;_defaultColor="primary";get value(){return this._value}set value(e){this._value=Me(e||0),this._changeDetectorRef.markForCheck()}_value=0;get bufferValue(){return this._bufferValue||0}set bufferValue(e){this._bufferValue=Me(e||0),this._changeDetectorRef.markForCheck()}_bufferValue=0;animationEnd=new Z;get mode(){return this._mode}set mode(e){this._mode=e,this._changeDetectorRef.markForCheck()}_mode="determinate";ngAfterViewInit(){this._ngZone.runOutsideAngular(()=>{this._cleanupTransitionEnd=this._renderer.listen(this._elementRef.nativeElement,"transitionend",this._transitionendHandler)})}ngOnDestroy(){this._cleanupTransitionEnd?.()}_getPrimaryBarTransform(){return`scaleX(${this._isIndeterminate()?1:this.value/100})`}_getBufferBarFlexBasis(){return`${this.mode==="buffer"?this.bufferValue:100}%`}_isIndeterminate(){return this.mode==="indeterminate"||this.mode==="query"}_transitionendHandler=e=>{this.animationEnd.observers.length===0||!e.target||!e.target.classList.contains("mdc-linear-progress__primary-bar")||(this.mode==="determinate"||this.mode==="buffer")&&this._ngZone.run(()=>this.animationEnd.next({value:this.value}))};static \u0275fac=function(t){return new(t||i)};static \u0275cmp=w({type:i,selectors:[["mat-progress-bar"]],hostAttrs:["role","progressbar","aria-valuemin","0","aria-valuemax","100","tabindex","-1",1,"mat-mdc-progress-bar","mdc-linear-progress"],hostVars:10,hostBindings:function(t,r){t&2&&(Y("aria-valuenow",r._isIndeterminate()?null:r.value)("mode",r.mode),te("mat-"+r.color),ne("_mat-animation-noopable",r._isNoopAnimation)("mdc-linear-progress--animation-ready",!r._isNoopAnimation)("mdc-linear-progress--indeterminate",r._isIndeterminate()))},inputs:{color:"color",value:[2,"value","value",q],bufferValue:[2,"bufferValue","bufferValue",q],mode:"mode"},outputs:{animationEnd:"animationEnd"},exportAs:["matProgressBar"],decls:7,vars:5,consts:[["aria-hidden","true",1,"mdc-linear-progress__buffer"],[1,"mdc-linear-progress__buffer-bar"],[1,"mdc-linear-progress__buffer-dots"],["aria-hidden","true",1,"mdc-linear-progress__bar","mdc-linear-progress__primary-bar"],[1,"mdc-linear-progress__bar-inner"],["aria-hidden","true",1,"mdc-linear-progress__bar","mdc-linear-progress__secondary-bar"]],template:function(t,r){t&1&&(D(0,"div",0),M(1,"div",1),h(2,ke,1,0,"div",2),A(),D(3,"div",3),M(4,"span",4),A(),D(5,"div",5),M(6,"span",4),A()),t&2&&(u(),B("flex-basis",r._getBufferBarFlexBasis()),u(),b(r.mode==="buffer"?2:-1),u(),B("transform",r._getPrimaryBarTransform()))},styles:[`.mat-mdc-progress-bar {
  --mat-progress-bar-animation-multiplier: 1;
  display: block;
  text-align: start;
}
.mat-mdc-progress-bar[mode=query] {
  transform: scaleX(-1);
}
.mat-mdc-progress-bar._mat-animation-noopable .mdc-linear-progress__buffer-dots,
.mat-mdc-progress-bar._mat-animation-noopable .mdc-linear-progress__primary-bar,
.mat-mdc-progress-bar._mat-animation-noopable .mdc-linear-progress__secondary-bar,
.mat-mdc-progress-bar._mat-animation-noopable .mdc-linear-progress__bar-inner.mdc-linear-progress__bar-inner {
  animation: none;
}
.mat-mdc-progress-bar._mat-animation-noopable .mdc-linear-progress__primary-bar,
.mat-mdc-progress-bar._mat-animation-noopable .mdc-linear-progress__buffer-bar {
  transition: transform 1ms;
}

.mat-progress-bar-reduced-motion {
  --mat-progress-bar-animation-multiplier: 2;
}

.mdc-linear-progress {
  position: relative;
  width: 100%;
  transform: translateZ(0);
  outline: 1px solid transparent;
  overflow-x: hidden;
  transition: opacity 250ms 0ms cubic-bezier(0.4, 0, 0.6, 1);
  height: max(var(--mat-progress-bar-track-height, 4px), var(--mat-progress-bar-active-indicator-height, 4px));
}
@media (forced-colors: active) {
  .mdc-linear-progress {
    outline-color: CanvasText;
  }
}

.mdc-linear-progress__bar {
  position: absolute;
  top: 0;
  bottom: 0;
  margin: auto 0;
  width: 100%;
  animation: none;
  transform-origin: top left;
  transition: transform 250ms 0ms cubic-bezier(0.4, 0, 0.6, 1);
  height: var(--mat-progress-bar-active-indicator-height, 4px);
}
.mdc-linear-progress--indeterminate .mdc-linear-progress__bar {
  transition: none;
}
[dir=rtl] .mdc-linear-progress__bar {
  right: 0;
  transform-origin: center right;
}

.mdc-linear-progress__bar-inner {
  display: inline-block;
  position: absolute;
  width: 100%;
  animation: none;
  border-top-style: solid;
  border-color: var(--mat-progress-bar-active-indicator-color, var(--mat-sys-primary));
  border-top-width: var(--mat-progress-bar-active-indicator-height, 4px);
}

.mdc-linear-progress__buffer {
  display: flex;
  position: absolute;
  top: 0;
  bottom: 0;
  margin: auto 0;
  width: 100%;
  overflow: hidden;
  height: var(--mat-progress-bar-track-height, 4px);
  border-radius: var(--mat-progress-bar-track-shape, var(--mat-sys-corner-none));
}

.mdc-linear-progress__buffer-dots {
  background-image: radial-gradient(circle, var(--mat-progress-bar-track-color, var(--mat-sys-surface-variant)) calc(var(--mat-progress-bar-track-height, 4px) / 2), transparent 0);
  background-repeat: repeat-x;
  background-size: calc(calc(var(--mat-progress-bar-track-height, 4px) / 2) * 5);
  background-position: left;
  flex: auto;
  transform: rotate(180deg);
  animation: mdc-linear-progress-buffering calc(250ms * var(--mat-progress-bar-animation-multiplier)) infinite linear;
}
@media (forced-colors: active) {
  .mdc-linear-progress__buffer-dots {
    background-color: ButtonBorder;
  }
}
[dir=rtl] .mdc-linear-progress__buffer-dots {
  animation: mdc-linear-progress-buffering-reverse calc(250ms * var(--mat-progress-bar-animation-multiplier)) infinite linear;
  transform: rotate(0);
}

.mdc-linear-progress__buffer-bar {
  flex: 0 1 100%;
  transition: flex-basis 250ms 0ms cubic-bezier(0.4, 0, 0.6, 1);
  background-color: var(--mat-progress-bar-track-color, var(--mat-sys-surface-variant));
}

.mdc-linear-progress__primary-bar {
  transform: scaleX(0);
}
.mdc-linear-progress--indeterminate .mdc-linear-progress__primary-bar {
  left: -145.166611%;
}
.mdc-linear-progress--indeterminate.mdc-linear-progress--animation-ready .mdc-linear-progress__primary-bar {
  animation: mdc-linear-progress-primary-indeterminate-translate calc(2s * var(--mat-progress-bar-animation-multiplier)) infinite linear;
}
.mdc-linear-progress--indeterminate.mdc-linear-progress--animation-ready .mdc-linear-progress__primary-bar > .mdc-linear-progress__bar-inner {
  animation: mdc-linear-progress-primary-indeterminate-scale calc(2s * var(--mat-progress-bar-animation-multiplier)) infinite linear;
}
[dir=rtl] .mdc-linear-progress.mdc-linear-progress--animation-ready .mdc-linear-progress__primary-bar {
  animation-name: mdc-linear-progress-primary-indeterminate-translate-reverse;
}
[dir=rtl] .mdc-linear-progress.mdc-linear-progress--indeterminate .mdc-linear-progress__primary-bar {
  right: -145.166611%;
  left: auto;
}

.mdc-linear-progress__secondary-bar {
  display: none;
}
.mdc-linear-progress--indeterminate .mdc-linear-progress__secondary-bar {
  left: -54.888891%;
  display: block;
}
.mdc-linear-progress--indeterminate.mdc-linear-progress--animation-ready .mdc-linear-progress__secondary-bar {
  animation: mdc-linear-progress-secondary-indeterminate-translate calc(2s * var(--mat-progress-bar-animation-multiplier)) infinite linear;
}
.mdc-linear-progress--indeterminate.mdc-linear-progress--animation-ready .mdc-linear-progress__secondary-bar > .mdc-linear-progress__bar-inner {
  animation: mdc-linear-progress-secondary-indeterminate-scale calc(2s * var(--mat-progress-bar-animation-multiplier)) infinite linear;
}
[dir=rtl] .mdc-linear-progress.mdc-linear-progress--animation-ready .mdc-linear-progress__secondary-bar {
  animation-name: mdc-linear-progress-secondary-indeterminate-translate-reverse;
}
[dir=rtl] .mdc-linear-progress.mdc-linear-progress--indeterminate .mdc-linear-progress__secondary-bar {
  right: -54.888891%;
  left: auto;
}

@keyframes mdc-linear-progress-buffering {
  from {
    transform: rotate(180deg) translateX(calc(var(--mat-progress-bar-track-height, 4px) * -2.5));
  }
}
@keyframes mdc-linear-progress-primary-indeterminate-translate {
  0% {
    transform: translateX(0);
  }
  20% {
    animation-timing-function: cubic-bezier(0.5, 0, 0.701732, 0.495819);
    transform: translateX(0);
  }
  59.15% {
    animation-timing-function: cubic-bezier(0.302435, 0.381352, 0.55, 0.956352);
    transform: translateX(83.67142%);
  }
  100% {
    transform: translateX(200.611057%);
  }
}
@keyframes mdc-linear-progress-primary-indeterminate-scale {
  0% {
    transform: scaleX(0.08);
  }
  36.65% {
    animation-timing-function: cubic-bezier(0.334731, 0.12482, 0.785844, 1);
    transform: scaleX(0.08);
  }
  69.15% {
    animation-timing-function: cubic-bezier(0.06, 0.11, 0.6, 1);
    transform: scaleX(0.661479);
  }
  100% {
    transform: scaleX(0.08);
  }
}
@keyframes mdc-linear-progress-secondary-indeterminate-translate {
  0% {
    animation-timing-function: cubic-bezier(0.15, 0, 0.515058, 0.409685);
    transform: translateX(0);
  }
  25% {
    animation-timing-function: cubic-bezier(0.31033, 0.284058, 0.8, 0.733712);
    transform: translateX(37.651913%);
  }
  48.35% {
    animation-timing-function: cubic-bezier(0.4, 0.627035, 0.6, 0.902026);
    transform: translateX(84.386165%);
  }
  100% {
    transform: translateX(160.277782%);
  }
}
@keyframes mdc-linear-progress-secondary-indeterminate-scale {
  0% {
    animation-timing-function: cubic-bezier(0.205028, 0.057051, 0.57661, 0.453971);
    transform: scaleX(0.08);
  }
  19.15% {
    animation-timing-function: cubic-bezier(0.152313, 0.196432, 0.648374, 1.004315);
    transform: scaleX(0.457104);
  }
  44.15% {
    animation-timing-function: cubic-bezier(0.257759, -0.003163, 0.211762, 1.38179);
    transform: scaleX(0.72796);
  }
  100% {
    transform: scaleX(0.08);
  }
}
@keyframes mdc-linear-progress-primary-indeterminate-translate-reverse {
  0% {
    transform: translateX(0);
  }
  20% {
    animation-timing-function: cubic-bezier(0.5, 0, 0.701732, 0.495819);
    transform: translateX(0);
  }
  59.15% {
    animation-timing-function: cubic-bezier(0.302435, 0.381352, 0.55, 0.956352);
    transform: translateX(-83.67142%);
  }
  100% {
    transform: translateX(-200.611057%);
  }
}
@keyframes mdc-linear-progress-secondary-indeterminate-translate-reverse {
  0% {
    animation-timing-function: cubic-bezier(0.15, 0, 0.515058, 0.409685);
    transform: translateX(0);
  }
  25% {
    animation-timing-function: cubic-bezier(0.31033, 0.284058, 0.8, 0.733712);
    transform: translateX(-37.651913%);
  }
  48.35% {
    animation-timing-function: cubic-bezier(0.4, 0.627035, 0.6, 0.902026);
    transform: translateX(-84.386165%);
  }
  100% {
    transform: translateX(-160.277782%);
  }
}
@keyframes mdc-linear-progress-buffering-reverse {
  from {
    transform: translateX(-10px);
  }
}
`],encapsulation:2,changeDetection:0})}return i})();function Me(i,n=0,e=100){return Math.max(n,Math.min(e,i))}var De=(()=>{class i{static \u0275fac=function(t){return new(t||i)};static \u0275mod=J({type:i});static \u0275inj=L({imports:[be]})}return i})();var P=class i{minutes=se(20);timeEnd=ie();initTime=Date.now();totalSeconds=l(()=>this.minutes()*60);tick=pe(U(1e3),{initialValue:0});remainingSeconds=l(()=>{let n=this.tick(),e=(Date.now()-this.initTime)/1e3;return Math.max(this.totalSeconds()-e,0)});progress=l(()=>100-this.remainingSeconds()/this.totalSeconds()*100);displayTime=l(()=>{let n=this.remainingSeconds(),e=Math.floor(n/60),t=Math.floor(n%60);return`${e}:${t.toString().padStart(2,"0")}`});constructor(){G(()=>{this.remainingSeconds()<=0&&this.timeEnd.emit()})}static \u0275fac=function(e){return new(e||i)};static \u0275cmp=w({type:i,selectors:[["app-timer"]],inputs:{minutes:[1,"minutes"]},outputs:{timeEnd:"timeEnd"},decls:3,vars:2,consts:[[1,"timer-display"],["mode","determinate",3,"value"]],template:function(e,t){e&1&&(a(0,"div",0),d(1),o(),ee(2,"mat-progress-bar",1)),e&2&&(u(),re(t.displayTime()),u(),y("value",t.progress()))},dependencies:[De,Ie],styles:["[_nghost-%COMP%]{display:block;padding:14px 18px 18px;border:1px solid var(--app-border-color);border-radius:var(--app-radius);background:var(--app-card-bg);box-shadow:var(--app-shadow)}.timer-display[_ngcontent-%COMP%]{text-align:center;margin-bottom:12px;font-size:28px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--mat-sys-primary)}"],changeDetection:0})};function qe(i,n){if(i&1){let e=I();a(0,"app-timer",7),v("timeEnd",function(){g(e);let r=c(3);return f(r.onTimeEnd())}),o()}if(i&2){let e=c(3);y("minutes",e.examMinutes)}}function Ne(i,n){if(i&1){let e=I();a(0,"button",8),v("click",function(){g(e);let r=c(3);return f(r.onFinish())}),d(1,"\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u0438"),o()}}function Xe(i,n){if(i&1){let e=I();h(0,qe,1,1,"app-timer",1),a(1,"app-question-switcher",2),v("setQuestionIndex",function(r){g(e);let s=c(2);return f(s.setQuestionIndex(r))}),o(),a(2,"app-question-card",3),v("setAnswer",function(r){g(e);let s=c(2);return f(s.onSetAnswer(r))}),o(),a(3,"div",4)(4,"button",5),v("click",function(){g(e);let r=c(2);return f(r.onPrev())}),d(5,"\u2039 \u041D\u0430\u0437\u0430\u0434"),o(),h(6,Ne,2,0,"button",6),a(7,"button",5),v("click",function(){g(e);let r=c(2);return f(r.onNext())}),d(8,"\u0414\u0430\u043B\u0456 \u203A"),o()()}if(i&2){let e=c(2);b(e.isExam()?0:-1),u(),y("answers",e.answers())("currentQuestionIndex",e.currentQuestionIndex())("reveal",!e.isExam()),u(),y("question",e.currentQuestion())("answer",e.currentAnswer())("reveal",!e.isExam())("explain",!e.isExam()),u(2),y("disabled",e.currentQuestionIndex()===0),u(2),b(e.mode()!=="mistakes"||!e.hasUnanswered()?6:-1),u(),y("disabled",e.currentQuestionIndex()>=e.questionsCount()-1)}}function Ve(i,n){i&1&&(a(0,"p"),d(1,"\u041F\u043E\u043C\u0438\u043B\u043E\u043A \u043D\u0435\u043C\u0430\u0454 \u{1F31E}"),o())}function Re(i,n){i&1&&(a(0,"p"),d(1,"\u041F\u0438\u0442\u0430\u043D\u044C \u043D\u0435 \u0437\u043D\u0430\u0439\u0434\u0435\u043D\u043E."),o())}function Oe(i,n){if(i&1&&(a(0,"div",0),h(1,Ve,2,0,"p")(2,Re,2,0,"p"),a(3,"a",9),d(4,"\u041D\u0430 \u0433\u043E\u043B\u043E\u0432\u043D\u0443"),o()()),i&2){let e=c(2);u(),b(e.mode()==="mistakes"?1:2)}}function Fe(i,n){if(i&1&&h(0,Xe,9,11)(1,Oe,5,1,"div",0),i&2){let e=c();b(e.questionsCount()?0:1)}}function ze(i,n){if(i&1){let e=I();a(0,"div",0)(1,"p"),d(2,"\u041D\u0435 \u0432\u0434\u0430\u043B\u043E\u0441\u044F \u0437\u0430\u0432\u0430\u043D\u0442\u0430\u0436\u0438\u0442\u0438 \u043F\u0438\u0442\u0430\u043D\u043D\u044F. \u041F\u0435\u0440\u0435\u0432\u0456\u0440\u0442\u0435 \u0456\u043D\u0442\u0435\u0440\u043D\u0435\u0442 \u0456 \u0441\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0449\u0435 \u0440\u0430\u0437."),o(),a(3,"p"),d(4,"\u0417\u0431\u0435\u0440\u0435\u0436\u0435\u043D\u0438\u0439 \u043F\u0440\u043E\u0433\u0440\u0435\u0441 \u043D\u0435 \u0437\u043C\u0456\u043D\u0435\u043D\u043E."),o(),a(5,"button",10),v("click",function(){g(e);let r=c();return f(r.start())}),d(6,"\u0421\u043F\u0440\u043E\u0431\u0443\u0432\u0430\u0442\u0438 \u0449\u0435 \u0440\u0430\u0437"),o(),a(7,"a",9),d(8,"\u041D\u0430 \u0433\u043E\u043B\u043E\u0432\u043D\u0443"),o()()}}var Ae=class i{testService=m(Q);activatedRoute=m(oe);dialog=m(Te);examMinutes=de;isExam=this.testService.isExam;mode=this.testService.mode;loaded=this.testService.loaded;questionsCount=this.testService.questionsCount;currentQuestion=this.testService.currentQuestion;currentQuestionIndex=this.testService.currentQuestionIndex;currentAnswer=this.testService.currentAnswer;answers=this.testService.answers;loadError=this.testService.loadError;ngOnInit(){this.start()}start(){let n=this.activatedRoute.snapshot.data.mode,e=this.activatedRoute.snapshot.params.id;this.testService.startTest(n,e?+e:void 0)}hasUnanswered=l(()=>this.answers().some(n=>!p(n)));onSetAnswer(n){this.testService.setAnswer(n),this.isExam()&&this.testService.nextQuestion()}setQuestionIndex(n){this.testService.updateCurrentQuestionIndex(n)}onPrev(){this.setQuestionIndex(this.currentQuestionIndex()-1)}onNext(){this.setQuestionIndex(this.currentQuestionIndex()+1)}onTimeEnd(){this.testService.finishTest()}onFinish(){if(!this.isExam()){this.testService.finishTest();return}let n=this.answers().filter(t=>!p(t)).length,e={title:"\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u0438 \u0456\u0441\u043F\u0438\u0442?",message:n?`\u0411\u0435\u0437 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u0456: ${n}. \u041F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u0456 \u043F\u0438\u0442\u0430\u043D\u043D\u044F \u0440\u0430\u0445\u0443\u044E\u0442\u044C\u0441\u044F \u044F\u043A \u043F\u043E\u043C\u0438\u043B\u043A\u0438 (\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u043E \u043D\u0435 \u0431\u0456\u043B\u044C\u0448\u0435 ${k}).`:"\u0412\u0438 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u043B\u0438 \u043D\u0430 \u0432\u0441\u0456 \u043F\u0438\u0442\u0430\u043D\u043D\u044F.",confirmText:"\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u0438"};this.dialog.open(Se,{data:e}).afterClosed().subscribe(t=>{t&&this.testService.finishTest()})}static \u0275fac=function(e){return new(e||i)};static \u0275cmp=w({type:i,selectors:[["app-test"]],decls:2,vars:1,consts:[[1,"empty"],[3,"minutes"],[3,"setQuestionIndex","answers","currentQuestionIndex","reveal"],[3,"setAnswer","question","answer","reveal","explain"],[1,"actions"],["matButton","outlined",3,"click","disabled"],["matButton","outlined"],[3,"timeEnd","minutes"],["matButton","outlined",3,"click"],["matButton","outlined","routerLink","/"],["matButton","filled",3,"click"]],template:function(e,t){e&1&&h(0,Fe,2,1)(1,ze,9,0,"div",0),e&2&&b(t.loaded()?0:t.loadError()?1:-1)},dependencies:[ve,ye,me,P,xe,we],styles:["app-timer[_ngcontent-%COMP%], app-question-switcher[_ngcontent-%COMP%]{margin-bottom:14px}.actions[_ngcontent-%COMP%]{gap:10px;display:flex;justify-content:center;margin-top:24px}.empty[_ngcontent-%COMP%]{text-align:center}.empty[_ngcontent-%COMP%]   button[_ngcontent-%COMP%], .empty[_ngcontent-%COMP%]   a[_ngcontent-%COMP%]{margin:4px}"],changeDetection:0})};export{Ae as TestComponent};
