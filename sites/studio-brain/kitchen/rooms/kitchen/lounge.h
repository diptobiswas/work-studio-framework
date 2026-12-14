// Included by light.cpp for the round pavilion. The floor sees 2.08 cm per
// texel. Above it a 12.5 cm probe lattice covers 16 x 6 x 16 metres, stored
// as 48 slices in a 6 x 8 grid. All sampling uses the same room-local basis.
// R stores accessibility, G soft sunlight visibility, B local warm radiance.
constexpr int columns=1, width=768, pitch=128, layers=48;
constexpr int slicesPerRow=width/pitch;
constexpr int height=width+pitch*(layers/slicesPerRow);
static_assert(width%pitch==0 && layers%slicesPerRow==0);
unsigned char pixels[height*width*3];
struct Lamp {float x,y,z,radius;};
vector<Lamp> bulbs;
const V key=unit(V{-.68f,.28f,-.68f});
const V tangent=unit(cross(key,V{0,1,0}));
const V bitangent=cross(key,tangent);
const V center{0,0,-7.7f};

float visible(V p,V light) {
  V delta=light-p;
  float distance=sqrtf(dot(delta,delta));
  if(distance<.001f)return 1.f;
  return trace(p,delta/distance,distance,true)>=distance?1.f:0.f;
}

V irradiance(V p,bool floor,unsigned& seed) {
  auto random=[&](){seed=1664525*seed+1013904223;return float(seed>>8)/16777216.f;};
  float phase=6.283185f*random();
  // Cosine hemisphere at grade, isotropic visibility probes elsewhere.
  // Use distance decay for soft contact shadows instead of fully occluding
  // the room wherever a surface lies between a sample and the sky.
  float ambient=0,sun=0,warm=0;
  const int count=floor?18:22, penumbra=floor?7:4;
  for(int j=0;j<count;j++){
    float t=(j+random())/count,phi=phase+2.3999632f*j;
    float y=floor?sqrtf(t):2.f*t-1.f;
    float r=sqrtf(max(0.f,1.f-y*y));
    V d{r*cosf(phi),y,r*sinf(phi)};
    float distance=trace(p,d,1.65f);
    ambient+=1.f-1.f/(1.f+4.f*distance);
    if(j<penumbra){
      float spread=.047f*sqrtf((j+.5f)/penumbra);
      V toSun=key+(tangent*cosf(phi)+bitangent*sinf(phi))*spread;
      sun+=trace(p,toSun,18.f,true)>=18.f;
    }
  }
  ambient/=count;
  ambient=floor?ambient*1.145f:(ambient-.24f)*1.84f;
  sun/=penumbra;

  // Sample each paper lamp across its actual luminous surface. The glow falls
  // off by solid angle while furniture and branches shadow the individual bulbs.
  for(auto light:bulbs){
    V lamp{light.x,light.y,light.z};
    V delta=lamp-p;
    float r=light.radius, energy=r*r/(dot(delta,delta)+r*r);
    if(energy<.004f)continue;
    V sample=lamp+V{random()-.5f,random()-.5f,random()-.5f}*(1.25f*r);
    warm+=3.0f*energy*visible(p,sample);
  }
  // The recessed ring throws grazing light across the carpet and sofa base.
  V radial=p-center;
  radial.y=0;
  float radius=sqrtf(dot(radial,radial));
  if(radius>1.29f&&radius<5.4f){
    V edge=center+radial*(1.48f/radius);
    for(float h:{.13f,.59f}){
      V source=edge+V{0,h,0};
      V delta=source-p;
      warm+=.43f*visible(p,source)/(.65f+3.3f*dot(delta,delta));
    }
  }
  return V{clamp(ambient,0.f,1.f),sun,clamp(warm,0.f,1.f)};
}

bool bakeLounge(const string& path){
  ifstream lights(path+"/lamps.bin",ios::binary);
  Lamp lamp;
  while(lights.read((char*)&lamp,sizeof lamp))bulbs.push_back(lamp);
  if(bulbs.empty())return false;
  vector<V> samples(width*height);
  constexpr int workers=6;
  vector<thread> pool;
  // Interleave rows to balance the denser areas of the scene across cores.
  for(int k=0;k<workers;k++)pool.emplace_back([&,k](){
    for(int row=k;row<height;row+=workers){
      unsigned seed=10777u+row*22817u;
      bool floor=row<width;
      for(int x=0;x<width;x++){
        int layer=floor?0:(row-width)/pitch*slicesPerRow+x/pitch;
        int size=floor?width:pitch;
        float u=((x%size+.5f)/size-.5f)*16.f;
        float v=((row%size+.5f)/size-.5f)*16.f;
        float r2=u*u+v*v;
        if(r2>64.f)continue;
        float y=floor?(r2<5.4f*5.4f?.065f:.022f):(layer+.5f)/8.f;
        samples[row*width+x]=irradiance(center+V{u,y,v},floor,seed);
      }
    }
  });
  for(auto& t:pool)t.join();

  // Denoise each slice separately. Probes are smoothed less to retain small
  // creases, deep cushions, airborne lights and narrow tree silhouettes.
  for(int y=0;y<height;y++)for(int x=0;x<width;x++){
    int size=y<width?width:pitch, extent=y<width?2:1;
    int left=(x/size)*size, top=(y/size)*size;
    V total=0;
    float weight=0;
    for(int j=-extent;j<=extent;j++)for(int i=-extent;i<=extent;i++){
      int u=clamp(x+i,left,left+size-1),v=clamp(y+j,top,top+size-1);
      float w=expf(-(i*i+j*j)*(y<width?.36f:1.55f));
      total+=samples[v*width+u]*w;
      weight+=w;
    }
    for(int c=0;c<3;c++)pixels[(y*width+x)*3+c]=255.f*total[c]/weight+.5f;
  }
  return true;
}
