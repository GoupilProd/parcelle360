import unittest
import numpy as np
from miroir import associer


class Reflet(unittest.TestCase):
    def test_paire_et_recentrage(self):
        a = np.array([[.1,.2,.3,.4,0,.4]])
        b = np.array([[.68,.2,.88,.4,0,.46]])
        np.testing.assert_allclose(associer(a,b),[[.11,.2,.31,.4,0,.43]])
        self.assertEqual(len(associer(b,a)),1)
        self.assertEqual(len(associer(a,a)),0)

    def test_un_seul_vote_par_reflet(self):
        a = np.array([[.1,.2,.3,.4,0,.49],[.15,.2,.35,.4,0,.48]])
        b = np.array([[.68,.2,.88,.4,0,.46]])
        self.assertEqual(len(associer(a,b)),1)

    def test_pas_de_porte_inventee(self):
        a = np.array([[.1,.2,.3,.4,0,.47]])
        b = np.array([[.7,.2,.9,.4,1,.46]])
        self.assertEqual(len(associer(a,b)),0)
        np.testing.assert_array_equal(associer(b,a),b)

    def test_absence_ou_signal_isole(self):
        vide = np.empty((0,6))
        a = np.array([[.1,.2,.3,.4,0,.51]])
        np.testing.assert_array_equal(associer(a,vide),a)
        self.assertEqual(associer(vide,a).shape,(0,6))
