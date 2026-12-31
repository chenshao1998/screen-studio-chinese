import wave,math,struct
with open("pulse.wav","xb") as output, wave.open(output,"wb") as w:
 w.setparams((1,2,48000,0,'NONE',''))
 for i in range(48000*4):
  t=i/48000;u=t%1
  v=math.sin(t*math.tau*937)*max(0,min(1,u*50,(.33-u)*50))*5600
  w.writeframesraw(struct.pack('<h',int(v)))
