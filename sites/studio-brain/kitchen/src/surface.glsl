uniform sampler2D pool,mineral,annexMap;
uniform float webBuild;
uniform vec2 res;
uniform int pass;
// The same local basis as bake/light.cpp. A two-texel guard keeps adjacent
// pavilions from bleeding into one another through the mip chain.
vec3 baked(vec3 p) {
  float face;
  vec2 uv;
  if(p.y<.03||p.y>5.54){
    face=p.y<.03?2.:3.;
    uv=vec2(.5+p.x/7.2,(p.z+5.335)/5.5);
  }else if(abs(p.x)>3.59){
    face=p.x<0.?0.:1.;
    uv=vec2((p.z+5.335)/5.5,p.y/5.55);
  }else{
    face=p.z<-3.?4.:5.;
    uv=vec2(.5+p.x/7.2,p.y/5.55);
  }
  return textureLod(annexMap,(vec2(0.,face)+clamp(uv,.008,.992))/vec2(1.,6.),.34).rgb;
}
vec3 accent(){
  return room==pavilionSlot?vec3(1.,.39,.1):vec3(.1,.83,1.);
}
vec3 rock(vec2 p,bool timber){
  vec2 q=1.-abs(mod(p,2.)-1.);
  q.y=q.y*.472+(timber?.014:.514);
  return textureGrad(mineral,q,dFdx(p)*vec2(1.,.472),dFdy(p)*vec2(1.,.472)).rgb;
}
float contactSpot(vec2 p,vec2 center,vec2 scale){
  vec2 q=(p-center)/scale;
  return exp(-dot(q,q));
}
uniform sampler2D contactMap;
float sliceLight(float layer,vec2 st){
  vec2 tile=vec2(mod(layer,10.),floor(layer*.1));
  return textureLod(contactMap,(tile+st)/vec2(10.,8.),0.).r;
}
float contactLight(vec3 p){
  vec2 st=clamp((p.xz+vec2(3.6,5.335))/vec2(7.2,5.5),.007,.993);
  float h=clamp(p.y*80./5.55-.5,0.,79.);
  return mix(sliceLight(floor(h),st),sliceLight(ceil(h),st),fract(h));
}
// Paper diffusers soften the inverse-square falloff. Evaluate in the local
// frame so the warm bounce follows each pavilion around the causeway.
float spill(vec3 d,vec3 n){
  float d2=dot(d,d)+.19;
  return (.23+.77*max(0.,dot(n,d)*inversesqrt(d2)))/d2;
}
float practicals(vec3 p,vec3 n){
  return spill(vec3(-2.72,2.56,-3.99)-p,n)+spill(vec3(2.72,2.56,-3.11)-p,n);
}
void main(){
  vec3 N=normalize(norm),D=normalize(point-eye);
  if(dot(N,D)>0.)N=-N;
  vec3 R=reflect(D,N);
  vec2 screen=gl_FragCoord.xy/res;
  float fres=pow(1.-max(0.,dot(-D,N)),4.);
  vec3 P=local;
  vec2 plane=abs(N.y)>.55?P.xz:P.xy+vec2(P.z*.43,.0);

  vec3 L=normalize(vec3(-.42,.44,-.77));
  float lambert=max(0.,dot(N,L));
  vec3 warm=vec3(1.,.806,.648);

  vec3 base=tint;
  float rough=noise(plane*47.)-.5;
  float dist=length(point-eye);
  vec3 c;
  if(kind==35){
    float rib=pow(.5+.5*cos(uv.x*6.28318*24.),14.);
    float thread=pow(.5+.5*cos(uv.y*6.28318*97.),6.);
    float paper=fleck(uv*1307.)-.5;
    float lightness=1.-pow(abs(uv.y-.5)*2.,1.7);
    c=mix(vec3(.87,.497,.25),vec3(1.32,1.024,.677),lightness)*(.97-.211*rib-.041*thread+.084*paper);
    c+=vec3(.11,.133,.13)*pow(max(0.,dot(-D,N)),2.);
  }else if(kind==9){
    float shadow=cloudLight(point);
    vec2 g=point.xz;
    float f=fleck(g*208.);
    float aggregates=noise(g*3.7);
    vec4 refl=textureLod(pool,screen+vec2(rough,.3*rough)*.012,3.2);
    vec3 shine=environment(R)*(1.-refl.a)+refl.rgb;
    float pores=rock(g*vec2(.54,1.08),false).g-.787;
    vec3 stone=vec3(.897,.807,.783)+.051*rough+.044*(aggregates-.5)+.036*(f-.5)+.38*pores;
    vec2 seams=abs(fract((g+vec2(.75,.0))/2.75)-.5)*2.75;
    vec2 sz=max(fwidth(g),vec2(.001));
    vec2 groove=1.-smoothstep(vec2(0.),sz*1.45+.0018,seams);
    stone-=.109*max(groove.x*min(1.,.011/sz.x),groove.y*min(1.,.011/sz.y));
    stone*=mix(vec3(.695,.699,.811),vec3(1.09,1.025,.968),shadow);
    // Pores catch grazing light along the bevel on the sunward joint.
    vec2 bevel=1.-smoothstep(vec2(.0),sz+.012,abs(seams-.013));
    stone+=.064*warm*max(bevel.x,bevel.y)*shadow*min(1.,.015/max(sz.x,sz.y));
    c=mix(stone,shine,.195+fres*.367+.047*rough);
    c+=.11*warm*pow(max(0.,dot(R,sun)),64.);
    if(N.y<.4){
      float lace=texture(grains,g*.086+point.y*vec2(.44,-.72)+clock*.016).b;
      c*=.68+point.y*.84;
      c+=vec3(.58,.32,.19)*lace*lace;
    }
  }else if(kind==8){
    vec3 facet=normalize(cross(dFdx(point),dFdy(point)));
    float rim=smoothstep(.0,.032,point.y+.135);
    c=tint*mix(vec3(.695,.54,.637),vec3(.98,.937,.96),rim);
    c+=.114*dot(facet,L)+rough*.072;
    c+=warm*.59*pow(max(0.,dot(reflect(D,facet),sun)),72.);
  }else if(kind==49||kind==48){
    vec3 bounce=loungeLight(P,N*vec3(-1.,1.,-1.),false);
    float sunlight=cloudLight(point);
    if(kind==49){
      // The leaf is thin enough to transmit warm light from the lake.
      float transmit=max(.0,dot(-N,normalize(vec3(.68,.28,.68))));
      float vein=1.-smoothstep(.0,.018+fwidth(uv.y),abs(uv.y));
      vec3 lit=bounce+sunlight*(.11+transmit*.48)*vec3(1.05,.94,.63);
      c=base*sqrt(lit)*(.79+.27*uv.x);
      c+=vec3(1.,.58,.18)*(.076*vein+.11*fres+.058*transmit);
    }else{
      // Axial furrows follow the sweep of the wood through the fork.
      float groove=noise(uv*vec2(96.,8.)+rough*.16+noise(P.xy*8.+P.z*9.)*1.3);
      float patina=noise(P.xy*7.2+P.z*4.1);
      c=base*sqrt(bounce+.068)*(.63+.54*groove+.29*patina+.19*rough);
      c+=vec3(.15,.18,.12)*smoothstep(.55,.85,patina)*max(0.,N.y);
    }
  }else if(kind==28){
    c=base*(1.08+.17*sin(clock*1.4+P.y*4.+P.x))+.09;
  }else if(kind==4||kind==15||kind==21||kind==23){
    c=base*1.16+vec3(.14,.091,.052);
  }else{
    vec3 hue=accent();
    // Empty floors omit the blue channel of the shared exhibit bake.
    bool exhibit=hasExhibit(room);
    vec3 origin=room==pavilionSlot?vec3(0.,.86,-7.7):vec3(1.06,1.54,-3.65);
    float radial=length(P.xz-origin.xz);
    float falloff=length(P-origin);
    float front=exp(-abs(P.z)*.63)*exp(-abs(P.x)*.4);
    float rear=exp(-abs(P.z+5.35)*.61)*exp(-abs(P.x)*.47);
    float skyFill=front+rear;
    float ao=1.;
    vec3 transfer=vec3(.82,.051+.12*skyFill,.163);
    if(kind==13){
      if(room!=pavilionSlot){
        // Fade to open sky beyond the rectangular furniture light map.
        vec2 over=abs(P.xz+vec2(0.,2.585))-vec2(3.6,2.75);
        transfer=mix(baked(P),vec3(.97,.29,.04),smoothstep(-.08,.34,max(over.x,over.y)));
      }
      ao=transfer.x;
      vec2 chart=abs(N.y)>.6?P.xz:vec2(P.y,P.x+P.z);
      vec3 marble=rock(chart*vec2(.415,.83),false);
      base*=1.+.46*(marble.g-.75)+.025*rough;
    }
    float edge=abs(length(P.xz+vec2(0.,2.7))-4.53);
    float indirect=clamp(.6*skyFill+.15*max(0.,N.y),0.,1.);
    vec3 fill=mix(vec3(.33,.26,.365),vec3(.8,.67,.61),indirect);
    // Evaluate the irradiance sum in linear light, then return to display space.
    vec3 irradiance=(fill*ao*ao+.32*warm*lambert*ao);
    irradiance+=vec3(1.56,1.21,1.03)*transfer.g;
    if(exhibit)irradiance+=hue*transfer.b*1.27;

    float cove=exp(-abs(5.46-P.y)*3.6)*exp(-abs(abs(P.x)-3.54)*2.7);
    irradiance+=hue*1.72*cove;
    if(room==pavilionSlot){
      bool ground=P.y<.10&&N.y>.6&&(kind==13||kind==34);
      irradiance=loungeLight(P,N*vec3(-1.,1.,-1.),ground);
      irradiance+=hue*(.57+.07*sin(clock*1.35))/(.5+falloff*falloff);
      vec2 g=P.xz+vec2(0.,7.7);
      irradiance+=hue*(1.7*exp(-abs(length(g)-1.27)*4.56)*exp(-P.y*4.9));
      if(kind==2&&P.y>5.){
        float seam=abs(fract((length(g)-.846)/.886)-.002);
        float groove=min(seam,1.-seam);
        irradiance*=.45+.084*N.y;
        irradiance+=vec3(1.,.72,.43)*3.1*exp(-groove*11.);
      }
    }else{
      vec3 localN=N;
      localN.xz=-N.xz;
      irradiance+=vec3(1.,.56,.27)*practicals(P,localN)*ao;
      if(kind!=13){
        float openness=contactLight(P+localN*.063);
        irradiance*=mix(.12,1.17,smoothstep(.34,.87,openness))*(.83+.17*N.y);
      }
    }
    if(kind==13||kind==34||kind==25||kind==31){
      float sunlight=cloudLight(point);
      irradiance*=mix(vec3(.74,.81,.98),vec3(1.06,1.039,1.),sunlight);
    }
    base=upholstery(base,P,N,fres,kind,uv,room);
    vec3 linear=pow(max(vec3(.0),base),vec3(2.2))*irradiance;
    c=pow(linear,vec3(1./2.2));
    if(kind==13){
      float threshold=exp(-abs(P.y-.121)*8.)*exp(-edge*13.);
      if(room!=pavilionSlot)c+=hue*.31*threshold;
      if(P.y<.03&&N.y>.8){
        float inlay=exp(-abs(radial-.88)*11.)+.6*exp(-abs(radial-.5)*19.);
        if(room!=pavilionSlot&&exhibit)c+=hue*(.159*inlay+.22*exp(-radial*radial*2.1));
        vec4 reflected=textureLod(pool,screen+vec2(.007*rough),2.1+.87*rough);
        if(pass==0){
          vec3 spec=environment(R)*(1.-reflected.a)+reflected.rgb;
          c=mix(c,spec,.23+fres*.49);
        }
      }
    }
    vec3 glowDir=normalize(origin-P+vec3(.0001));
    float sheen=exhibit?pow(max(0.,dot(R,glowDir)),32.):0.;
    float beam=pow(max(0.,dot(R,normalize(vec3(-.59,.68,.479)))),24.);
    // Reflect pink sky, a dark lower hemisphere, and tall strips of portal light.
    vec3 gloss=vec3(0.);
    if(kind==3||kind==16||kind==6||kind==45||kind==17||kind==19||kind==18)
      gloss=environment(R);
    vec3 env=gloss*mix(.29,1.,smoothstep(-.5,.08,R.y))+.093*hue;
    float strip=pow(max(0.,1.-abs(dot(R,vec3(.44,0.,.9)))*2.2),5.);
    env=mix(env,vec3(1.24,1.07,1.03),strip*.765);
    env+=.5*beam+hue*sheen;
    if(kind==3||kind==16){
      float polish=kind==3?.63:.91;
      c=mix(c,env*base*1.12,polish)+.09*gloss;
      c+=(exhibit?hue*.16/(.31+falloff):vec3(0.))+.28*fres+.56*pow(strip,4.);
      if(kind==16)c+=vec3(.04,.155,.47)*(.5+.5*N.y);
    }
    if(kind==6||kind==45||kind==17||kind==19){
      c+=.111*env+.18*beam+fres*hue*.35;
    }
    if(kind==25)c+=warm*(.12*fres+.043*sheen);
    if(room==pavilionSlot&&kind==2&&P.y>5.){
      float rim=abs(fract((length(P.xz+vec2(0.,7.7))-7.043)/.886+.5)-.5);
      c+=vec3(1.15,.722,.301)*exp(-rim*16.);
    }
    if(room==pavilionSlot&&kind==5){
      vec2 bed=P.xz+P.y*vec2(.81,-.76);
      float patches=noise(bed*6.)-.5;
      float pores=fleck(bed*197.)-.5;
      float moss=smoothstep(.44,.68,N.y+.72*patches+.46*rough+pores*.45);
      c*=.887+.33*rough+.44*patches+.35*pores;
      c=mix(c,c*vec3(.52,.89,.21)+vec3(.059,.089,.028),.91*moss);
      c+=vec3(.116,.048,.013)*(1.-smoothstep(.0,.25,abs(P.y-.2)));
    }
    if(room==pavilionSlot&&kind==3){
      float grain=noise(P.xy*116.+P.z*107.)-.5;
      c=c*(.81+.132*grain)+vec3(.36,.18,.061)*strip+.118*hue/(.49+falloff);
    }
    if(kind==31){
      c+=hue*(.14*lambert+.23*fres+.092*sin(P.z*15.+P.x*7.));
      c*=.81+.31*noise(P.xy*21.);
    }
  }
  if(room>=0&&room!=pavilionSlot&&hasExhibit(room)&&P.z<-.31){
    vec3 scatter=vec3(1.06,1.54,-3.65)-P;
    // Small local halos are evaluated in world units, without a full-screen blur.
    c+=accent()*.099*exp(-length(scatter)*1.2);
  }
  if(room>=0&&P.z<.17){
    // Roll off the bright end of copper, porcelain and limestone while retaining
    // the fine structure that would clip on a normal sRGB canvas.
    float peak=max(c.r,max(c.g,c.b));
    float rolloff=max(.0,peak-.685);
    c*=min(1.,(.685+.331*(1.-exp(-rolloff*3.09)))/max(.001,peak));
    if(kind==4||kind==21||kind==15)c=mix(c,vec3(1.),.17);
  }
  if(kind==28)c=mix(vec3(.57,.603,.75),c,webBuild);
  if((kind>=15&&kind<=19)||kind==21||kind==23||kind==28)
    c=projectedModel(c,fres,max(0.,-N.y));
  if(room==pavilionSlot){
    // Soft light along the edge of the paper and below the copper table.
    float reach=length(P.xz+vec2(0.,7.7));
    c+=vec3(.51,.274,.071)*exp(-abs(reach-1.34)*5.-abs(P.y-.118)*6.);
    if(kind==35)c+=vec3(.10,.074,.017);
    c+=vec3(.157,.064,.033)*max(.0,dot(D,normalize(vec3(.68,.22,.68))))*max(.0,1.-reach*.09);
  }
  float mist=1.-exp(-max(0.,dist-6.)*.006);
  pixel=vec4(mix(c,vec3(.933,.731,.77),mist)+grain(),1.);
}
