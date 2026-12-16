/*
 * ZACKIRA AI - Modern WhatsApp Bot
 * (c) 2026 ZACK.
 * LICENCE : NCL
 *
 * Contact : +62 896-0686-0329
 * GitHub  : https://github.com/zackdev17
 *
 * Do not sell, monetize, or re-upload this script to other sites or repositories without explicit permission from ZACK.
 *
 * You may modify or share this script as long as you keep this header intact, do not alter the watermark, and credit ZACK as the original author and developer.
 *
 * Please don't remove or change the watermark.
 *
 * This file is protected and loads itself from an encrypted payload.
 * Editing the payload below will make the bot refuse to start.
 */

'use strict';
const crypto = require('crypto');
const vm = require('vm');
const Module = require('module');

const PASSPHRASE = 'zackira-ai-guard-v1';
const PAYLOAD = 'uLSBQ$^Gv_d`:CU3#;^LNWY:|<uR?+&TDI3V%IW`?9c-w%WRhPi~Uw#|"-WoKu[uQA99{GtSg<eRe/"Vp`}(FT3#$!vfbS+]!y8ny6*BXqDq>;%Zv7J<6I1#>/yvq+leF)^O9[#)gdT^$Nx5"?P13@nHzFX.tp_Ez+DS%cWwcc/!-vR%|w3dq?#<3kw-(UlP%Kvf@RL@o-bs0.ho561~^rlcl>]ky7b/>(qIqG?@ejO[{>osLt?}&RI)`<y7ZU`&5sMMZ%.vo-g<KW;[!HrH&1a{:(vls^)^8wsVr*AG$!fMkK:~n40OY*~W1H,)UARO&djXeM&5LC:%$g4M})[70@:Sba/]sK8?.~e0j;;@pF@DA572^J0kbg#{[N1t*WVeHM&"wUJf{txXV:**ro&BB],G18,*#Q5?XSFS4>?-w>hvvAY`^/2-N?~;wDUY`)"WN1`YvIO[[)1a{[)TWrXe|^"8BV*!?Wt3g|@$DP1%cs(uL[%0EpoH`~+r5>/lLG0s<*nkhIC``)W38sD,+)Xd1rz[!)Qv&{{S1F]+:OuO+!iY<<}fP.[sJ|}I9Rl9&,<TC0t)!,hL:XM)@|8GFL{gqdX$,@Zohm4)<QQ`4Te.`rS]*#eQ^..MW$:oB,6u%^:G3Zl]~2nCxc/}13okY!*[8E$Se.zUNF>%/0UF.,*C_m!%7Nc-C,UDvj!tFF86${/rOo,*WCJ|<rH(duL_*"iQZ3@[mKC^`+2c(@j5vW~Af[[cG%TUu.(r21|xhWD|iOz.8r[|.qwgQ}X7;,;Ei8P",#Bbv-+DpaR),#t1P@fXOn5%M-R7"kmpDl>:vTOeD^(>iIGrK.LW`"sP2y[WuV?t47::_XKM$4k+;<60Aw)^72b}A8:YVkHW]$wa$tZgcv&~<in6VE}^Ths0"[hMw$``rmcjJ]Zr/`S9QD>}[yoy)&MrC(#)xe4Fi|bu+"}f7F2@@@llz@IN7Hb*|"6qBd:!jP[+!o0@.(eQ#1z+](rq?"yACEB/4n{Ns>"mQ.;OC1H`%vUjF|t8o4Y&|hbH^*2F0{?;pb:vm-uv&(qeMY[$i6UTm~w4Lu_#;4M9dK+uvGF{|L09u!!$Edv9+~:If027`^tEaWK}XwbT#"ifk30`}dg_7h]%m7gLY*{)SueFb^,d6.ljp59?*Iy+fDt{(+DXbmB}OI_,jBTC;_g7$;7NF8`Wym,OAgkA^sDmM?/?4DY#UjMEU<X9{2-qh7/{?09beK(dGp}&u4|FKP#ZyKi4/>!p2})12r-{[.mCE_^<OC]KIdF}#cM[+[BBFxX!)Gl+ioDD-%)TH3jq^]!VEYU"@<Rr`?$aEsnr^{{pO</pzq-&Z4mdH:|~jOCdZ,:P_")#9fn4~.2Tv!GS&aQUu(@rGC4O~s6U^<oD@tz}`Dz^~0qK$]+Bohw{~(4qVA?;&yv4#"U1&<PvNZ?Fm0a8:@ltzl!&Wo1,!)lrr:*!WMgwO&3M(:g0O~dxg,WbVEp!(!Nde#:o2K61!.CKlb)|b9k##~CqQtH{&3v-fS|?.Uks0]C7U&G0R5{$.9i5mh.}Cv6$Bd-p+&]xUFX>@mU49q,*0x+<?akru^(<N4^abXe}`BuGAz<|tmolw"eMS*>"slZe^;)mI:u54,/;UnJu.??ofMOo/yl+"UA.>_kTNw<+#Ay8Up$"vaBsb)!{MBfUa!olj5p}.(EiN+4Y-c|?>65gS@KCdc&$mXY*[`dH*Mqv!+!stvkR*&@XqR2w,[4SF-U`;._OY4V)tqIIk^~[lBUl,0R1MF)PixMy(}$zo81B{mM+!MXf{(>3IJn(|>_0)ma9Zr!~nR5{#]N4W7~?pz&!EhCA7{89P>^^Bqe|PqUGt"^^QW!",diA<lh9vJ"%;P_+ILL?"906`!2o<^uxJz$$#0smeU;yoOmj{1I{8-{9Sq0//Ys65r%1V_]>@Me*jVjj``mu~)%3O)NfF)}_mU%&Waob;%hfcS"+GNy_5({[VRfGf*Z_ga?,ImSkS:WY0)%HMBrQ!J-wEx*~e-+*?X72uP/|qK#">oW{/:Ftu_(,&Beg<u-L`*Z2#;B8F^(lm~rA~~1n$!p-_s_^/)6xDxn)$?L9cMf,"~hX,%%xNvT$$?YoFCU>``R2DIG)?]hQpR@oA8ZI|;L31c`"%MA4^.@oF!>}hjxF)KZ@;[OB!.&HVL*&jOlW+kP@>~-p&tNFi~*wh8]`~AmSP$[%JmkHO>]iRiu<#LyE[qI}>>H_Y6|$`pSp:?V2y;HbH~(1L$/FAzUt,Kh_2L+1Yj#,rpK?RTL"3W!*>L6k8^(!sx-.@jcI,#KC8)uuz*&Tg6A?ONK<"|8Tsv/UE3/Pv12+2o&>xx+#>32.)[GE>yGf@|%jSl>B-{at0h5{rS,;DD~|.FUS0b>;~bA6T%LH$ND3#5jq4S,OpLT?WwHDM<&]p48Qg:%tgRF%dI:X9R*+hlYi6]UwZot!sEy}@"zM`%JAG-,{|wn:kU{<jMoNW.&Z-tX/wwzcx#al}@9jwi(trAK:>+kQjU3>:&0Jwv*1u6r!w1;}EUOGy*|&6-PtA]sO+XE`|TXMo`)+lhgJ"b1b$Yvu~%2HY4l:]:iO6BQ^/.Kio:SLd$;xOu4j](.TmIS[}adV,%}KC0Wh@()Cort^+{Wux/^ErEk<&@dtZ:tZGJ;L1w@*ap00@?5Uh>?_Na+<;2G+}`nLhL(&;LF5<[3owp^_s.IbH9]!fEt0:bbZy[#3QgFR+$|oi5,}O_g03@PYA.*P-**r-gR;%$jA?^>zkTnK,;?zA/;Ffcxo>^)_8)HP~!]ZVMt>,|L_`qyxX,?psvC+,p1bb*-z[>bV>,9Tc"glaR~##g1RZ.JLmK3#2Tf6*K4odB"rpENn[]Srmxe^8LjpC&@Auj(>1U*p5JYh@X-1`&^BTpM,Cl`;ZW`);xE_`;&dckpU<$}uXD,#`5a3?:<by$)0I%FZQ:Fmq<%)-TO!(Vw(&#RiL>]KXfJp,}gT_K}.(tc&qh>`~062zw!/]N6^aS9yp[)Et.W-C}jH]/,liZE&WdL}aWjns>(7q8s@{-Ij]-_:$<w0"}xoj8,1vRF^@;q1f*n7XF("E';

function descramble(str) {
    return str.replace(/[^A-Za-z0-9\-_]/g, '');
}

function b64urlDecode(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    return Buffer.from(str, 'base64');
}

function deriveKey() {
    return crypto.createHash('sha256').update(PASSPHRASE).digest();
}

function decrypt(buf) {
    const key = deriveKey();
    const iv = buf.subarray(0, 16);
    const data = buf.subarray(16);
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

let code;
try {
    code = decrypt(b64urlDecode(descramble(PAYLOAD)));
} catch (e) {
    console.error('\nBOT DIHENTIKAN: file "lib/guard.js" rusak atau diubah.\n');
    process.exit(1);
}

const mod = { exports: {} };
const wrapper = Module.wrap(code);
const script = new vm.Script(wrapper, { filename: __filename });
const fn = script.runInThisContext();
fn.call(mod.exports, mod.exports, require, mod, __filename, __dirname);

module.exports = mod.exports;
