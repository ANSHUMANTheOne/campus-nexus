(function(root){
  'use strict';
  class LightingEnergy {
    constructor(saved={}) {
      const c=saved.config;
      this.config=c&&Number.isInteger(c.fixtures)&&c.fixtures>0&&c.fixtures<=500&&Number.isFinite(c.watts)&&c.watts>0&&c.watts<=2000&&c.calibration&&typeof c.calibration==='object'?{fixtures:c.fixtures,watts:c.watts,calibration:{...c.calibration}}:{fixtures:6,watts:18,calibration:{}};
      this.kwh=Number.isFinite(saved.kwh)?Math.max(0,saved.kwh):0;
      this.onMs=Number.isFinite(saved.onMs)?Math.max(0,saved.onMs):0;
      this.state='uncertain';this.sampleAt=null;this.lastTick=null;this.brightness=null;
      this.freshMs=5000;this.reason='Calibration or fresh sensor reading required';
    }
    snapshot(){return {config:this.config,kwh:this.kwh,onMs:this.onMs};}
    configure(fixtures,watts,calibration){
      if(!Number.isInteger(fixtures)||fixtures<1||fixtures>500||!Number.isFinite(watts)||watts<=0||watts>2000)throw Error('Enter 1–500 fixtures and a positive rated wattage up to 2000 W.');
      for(const value of Object.values(calibration))if(!Number.isFinite(value)||value<0||value>100)throw Error('Calibration readings must be between 0 and 100 percent.');
      this.config={fixtures,watts,calibration:{...calibration}};this.state='uncertain';this.sampleAt=null;this.lastTick=null;this.reason='Fresh sensor reading required';
    }
    infer(value){
      const c=this.config.calibration,keys=['dayOff','dayOn','dimOff','dimOn'];
      if(keys.some(k=>!Number.isFinite(c[k])))return ['uncertain','Complete all four calibration readings'];
      // Both daylight and dim references participate. Overlapping on/off ranges
      // remain ambiguous even if one of the references is numerically closer.
      const within=(a,b)=>value>=Math.min(a,b)-5&&value<=Math.max(a,b)+5;
      const on=within(c.dayOn,c.dimOn),off=within(c.dayOff,c.dimOff);
      if(on&&!off)return ['on','Within the calibrated lights-on range'];
      if(off&&!on)return ['off','Within the calibrated lights-off range'];
      return ['uncertain',on&&off?'Daylight overlaps the on and off ranges':'Outside calibrated ranges'];
    }
    tick(now){
      if(!Number.isFinite(now))throw Error('Invalid clock');
      if(this.lastTick!==null&&now<this.lastTick){this.state='uncertain';this.sampleAt=null;this.reason='Clock changed; fresh reading required';}
      if(this.lastTick!==null&&this.sampleAt!==null&&this.state==='on'){
        const end=Math.min(now,this.sampleAt+this.freshMs),dt=Math.max(0,end-this.lastTick);
        this.onMs+=dt;this.kwh+=this.config.fixtures*this.config.watts*dt/3600000000;
      }
      this.lastTick=now;
      if(this.sampleAt===null||now-this.sampleAt>=this.freshMs){this.state='uncertain';this.reason='Sensor offline or reading stale';}
      return this.state;
    }
    sample(value,now,online=true){
      if(!Number.isFinite(now)||this.lastTick!==null&&now<this.lastTick){this.state='uncertain';this.sampleAt=null;this.lastTick=now;this.reason='Invalid or out-of-order reading';return;}
      const fresh=this.sampleAt!==null&&now-this.sampleAt<this.freshMs;
      const valid=online&&Number.isFinite(value)&&value>=0&&value<=100;
      const result=valid?this.infer(value):['uncertain','Sensor offline or unavailable'];
      if(fresh&&this.state==='on'&&result[0]==='on')this.tick(now);
      // State transitions and reconnections start a new timing interval. They
      // never backfill a gap from an old on reading or a saved browser session.
      this.lastTick=now;this.sampleAt=valid?now:null;this.brightness=valid?value:null;
      [this.state,this.reason]=result;
    }
  }
  root.LightingEnergy=LightingEnergy;
})(globalThis);
