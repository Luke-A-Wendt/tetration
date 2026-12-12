"""Finite polynomial fits to the base-e Abel equation. Requires mpmath.
python abel_fit.py --digits 120 --output abel-fit.csv
"""
import argparse
import csv
import sys
from math import comb
import mpmath as mp

DEGREES = (4, 8, 12, 16, 24, 32, 48)
REFERENCE = ('1.6463542337511945', '1.9329871767977398', '37149801960.55737')

def polynomial(coef, x):
    return mp.polyval(coef[::-1], x)

def differences(x, degree):
    """Columns of R before subtracting 1; the constant cancels."""
    y = mp.exp(x)
    return [y**k - x**k for k in range(1, degree + 1)]

def least_squares(lo, hi, nodes, half_anchor=False):
    # Eliminate the constant using P(1)=0. Add P(e)=1 as a linear constraint.
    degree = max(DEGREES)
    A = mp.matrix([differences(lo+(hi-lo)*(mp.mpf(j)+mp.mpf('.5'))/nodes, degree)
                   for j in range(nodes)])
    gram = A.T*A
    rhs = A.T*mp.ones(nodes,1)
    endpoint = differences(mp.mpf(1), degree)
    def fit(d):
        system = mp.matrix(d+1+int(half_anchor))
        system[:d,:d] = gram[:d,:d]
        for i in range(d):
            system[d,i] = system[i,d] = endpoint[i]
        if half_anchor:
            for i in range(d):
                system[d+1,i] = system[i,d+1] = mp.mpf('1.6')**(i+1)-1
        target = mp.matrix(list(rhs[:d,0])+[1]+([mp.mpf('.5')] if half_anchor else []))
        coeff = list(mp.lu_solve(system, target))[:d]
        return [-sum(coeff)] + coeff
    return fit

def taylor(d):
    # R^(m)(0)/m! = 0 for m=0,...,d-1. P(1)=0 fixes its constant.
    A = mp.matrix([[mp.mpf(k)**m/mp.factorial(m) - int(k == m)
                    for k in range(1,d+1)] for m in range(d)])
    coeff = list(mp.lu_solve(A,mp.matrix([1]+[0]*(d-1))))
    return [-sum(coeff)] + coeff

def increasing(coeff, upper):
    # Bernstein coefficients of P' on [1,upper]; positive coefficients suffice.
    d = len(coeff)-2
    b = [mp.fsum(j*coeff[j]*comb(j-1,i) for j in range(i+1,len(coeff))) *
         (upper-1)**i for i in range(d+1)]
    bern = [mp.fsum(b[i]*comb(j,i)/comb(d,i) for i in range(j+1)) for j in range(d+1)]
    def positive(row, depth):
        if min(row)>0: return True
        if min(row[0],row[-1])<=0 or depth==0: return False
        left,right = [row[0]],[row[-1]]
        while len(row)>1:
            row=[(x+y)/2 for x,y in zip(row,row[1:])]
            left.append(row[0]); right.append(row[-1])
        return positive(left,depth-1) and positive(right[::-1],depth-1)
    return positive(bern,12)

def invert(coef, h, upper):
    lo,hi = mp.mpf(1),upper
    if polynomial(coef,lo)>h or polynomial(coef,hi)<h: return None
    for _ in range(110):
        mid=(lo+hi)/2
        if polynomial(coef,mid)<h: lo=mid
        else: hi=mid
    return (lo+hi)/2

def run(digits, nodes, output):
    mp.mp.dps = digits
    fits = [('Taylor at 0',0,1,taylor)] + [
        (f'LS [{lo},{hi}]',lo,hi,least_squares(lo,hi,nodes))
        for lo,hi in [(0,1),(0,2),(1,2)]] + [
        ('LS [0,1] anchored',0,1,least_squares(0,1,nodes,half_anchor=True))]
    writer = csv.writer(output)
    writer.writerow(['fit','degree','increasing_1_to_e','inverse_interval','half','two_thirds','pi',
                     'pi_error_percent','max_validation_residual','P_e_minus_1'])
    for label,lo,hi,fit in fits:
        for d in DEGREES:
            c = fit(d)
            # Irrational interior offset keeps the validation points off the training grid.
            points = [mp.mpf(lo),mp.mpf(hi)] + [
                lo+(hi-lo)*(j+mp.sqrt(2)/3)/400 for j in range(400)]
            residual=max(abs(polynomial(c,mp.exp(x))-polynomial(c,x)-1) for x in points)
            monotone=increasing(c,mp.e)
            upper=mp.e if monotone else mp.mpf(2)
            vals=[None]*3
            if monotone or increasing(c,upper):
                vals=[invert(c,h,upper) for h in (mp.mpf(1)/2,mp.mpf(2)/3,mp.pi-3)]
                if vals[2] is not None:
                    vals[2]=mp.exp(mp.exp(mp.exp(vals[2])))
            err=100*(vals[2]/mp.mpf(REFERENCE[2])-1) if vals[2] is not None else None
            numbers=vals+[err,residual,polynomial(c,mp.e)-1]
            writer.writerow([label,d,monotone,'1 to e' if monotone else 'local 1 to 2']+['' if v is None else mp.nstr(v,16) for v in numbers])
            output.flush()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--digits',type=int,default=120)
    parser.add_argument('--nodes',type=int,default=128)
    parser.add_argument('--output')
    args=parser.parse_args()
    if args.output:
        with open(args.output,'w',newline='') as out: run(args.digits,args.nodes,out)
    else: run(args.digits,args.nodes,sys.stdout)
